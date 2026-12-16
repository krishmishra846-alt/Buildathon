import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleAgentMessage } from "@/lib/agent/agent-engine";
import {
  answerCallbackQuery,
  sendTelegramMessage,
  sendTelegramMessageWithButtons,
} from "@/lib/telegram/client";
import {
  getOrCreateBusinessConversation,
  resolveActiveBusinessContext,
  upsertCustomerLinkAndContext,
} from "@/lib/telegram/context";
import {
  getCustomerLinkedLeads,
  handleCustomerCommand,
  handleDealSelectionForPay,
  handleInstallmentSelectionForPay,
  handleProofSubmissionStep,
  sendBusinessSelector,
  verifyCustomerOwnsLead,
} from "@/lib/telegram/customer-commands";
import { processTelegramVoiceNote } from "@/lib/telegram/voice";
import type { Business, PaymentMethod } from "@/types/database";

interface TelegramUpdatePayload {
  update_id: number;
  callback_query?: {
    id: string;
    data?: string;
    from: {
      id: number;
      first_name?: string;
      last_name?: string;
      username?: string;
    };
    message?: {
      message_id: number;
      chat: { id: number; type: string };
    };
  };
  message?: {
    message_id: number;
    text?: string;
    caption?: string;
    photo?: { file_id: string; width: number; height: number }[];
    document?: {
      file_id: string;
      file_name?: string;
      mime_type?: string;
      file_size?: number;
    };
    voice?: {
      file_id: string;
      duration?: number;
      mime_type?: string;
      file_size?: number;
    };
    audio?: {
      file_id: string;
      duration?: number;
      mime_type?: string;
      file_size?: number;
    };
    chat: {
      id: number;
      type: string;
    };
    from?: {
      id: number;
      is_bot?: boolean;
      first_name?: string;
      last_name?: string;
      username?: string;
    };
  };
}

export async function POST(request: Request) {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (expectedSecret) {
    const providedSecret = request.headers.get("x-telegram-bot-api-secret-token");
    if (providedSecret !== expectedSecret) {
      return NextResponse.json({ error: "Invalid webhook secret" }, { status: 401 });
    }
  }

  let payload: TelegramUpdatePayload;
  try {
    payload = (await request.json()) as TelegramUpdatePayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  if (!payload || typeof payload.update_id !== "number") {
    return NextResponse.json({ error: "Missing update_id" }, { status: 400 });
  }

  const supabaseAdmin = createAdminClient();

  // Deduplicate using telegram_updates primary key
  const { error: dedupError } = await supabaseAdmin.from("telegram_updates").insert({
    update_id: payload.update_id,
    status: "processing",
  });

  if (dedupError) {
    // 23505 = unique_violation (duplicate update_id)
    if (dedupError.code === "23505") {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    return NextResponse.json({ error: dedupError.message }, { status: 500 });
  }

  try {
    // Handle inline keyboard callback queries
    if (payload.callback_query) {
      const cq = payload.callback_query;
      await answerCallbackQuery(cq.id);

      const chatId = cq.message?.chat.id ? String(cq.message.chat.id) : null;
      const tgUserId = cq.from?.id ? String(cq.from.id) : null;
      const cbData = cq.data ?? "";

      if (chatId) {
        // Handle explicit business switch confirmation or selection first
        if (cbData.startsWith("sw_confirm:") || cbData.startsWith("sel_biz:")) {
          const targetBizId = cbData.startsWith("sw_confirm:")
            ? cbData.slice(11)
            : cbData.slice(8);

          const { data: targetBiz } = await supabaseAdmin
            .from("businesses")
            .select("*")
            .eq("id", targetBizId)
            .maybeSingle();

          if (!targetBiz || (targetBiz as Business).is_active === false) {
            await sendTelegramMessage(chatId, "This business link is no longer active.");
          } else {
            const cbDisplay = [cq.from?.first_name, cq.from?.last_name]
              .filter(Boolean)
              .join(" ")
              .trim() || null;

            await upsertCustomerLinkAndContext({
              supabaseAdmin,
              businessId: targetBiz.id,
              chatId,
              telegramUserId: tgUserId,
              username: cq.from?.username ?? null,
            });

            const bizConv = await getOrCreateBusinessConversation({
              supabaseAdmin,
              businessId: targetBiz.id,
              chatId,
              userId: tgUserId,
              username: cq.from?.username ?? null,
              displayName: cbDisplay,
            });

            await handleCustomerCommand({
              supabaseAdmin,
              business: targetBiz as Business,
              conversation: bizConv,
              chatId,
              telegramUserId: tgUserId,
              commandText: "/start",
            });
          }

          await supabaseAdmin
            .from("telegram_updates")
            .update({ status: "processed", processed_at: new Date().toISOString() })
            .eq("update_id", payload.update_id);
          return NextResponse.json({ ok: true, businessSwitched: true });
        }

        if (cbData === "sw_cancel") {
          const uid = tgUserId || chatId;
          await supabaseAdmin
            .from("telegram_chat_context")
            .update({ pending_switch_business_id: null })
            .eq("telegram_user_id", uid)
            .eq("telegram_chat_id", chatId);
          await sendTelegramMessage(chatId, "Kept your current business context.");

          await supabaseAdmin
            .from("telegram_updates")
            .update({ status: "processed", processed_at: new Date().toISOString() })
            .eq("update_id", payload.update_id);
          return NextResponse.json({ ok: true, switchCancelled: true });
        }

        const ctxRes = await resolveActiveBusinessContext({
          supabaseAdmin,
          chatId,
          telegramUserId: tgUserId,
          username: cq.from?.username ?? null,
        });

        if (ctxRes.status === "needs_selection") {
          await sendBusinessSelector(
            supabaseAdmin,
            chatId,
            tgUserId,
            "You have interacted with multiple businesses. Please select which business you want to continue with:"
          );
          await supabaseAdmin
            .from("telegram_updates")
            .update({ status: "processed", processed_at: new Date().toISOString() })
            .eq("update_id", payload.update_id);
          return NextResponse.json({ ok: true, needsSelection: true });
        }

        if (ctxRes.status === "resolved") {
          const business = ctxRes.business;
          const conv = await getOrCreateBusinessConversation({
            supabaseAdmin,
            businessId: business.id,
            chatId,
            userId: tgUserId,
            username: cq.from?.username ?? null,
            displayName: [cq.from?.first_name, cq.from?.last_name]
              .filter(Boolean)
              .join(" ")
              .trim() || null,
          });

          if (cbData.startsWith("cmd:")) {
            await handleCustomerCommand({
              supabaseAdmin,
              business,
              conversation: conv,
              chatId,
              telegramUserId: tgUserId,
              commandText: cbData,
            });
          } else if (cbData.startsWith("pdeal:")) {
            const leadId = cbData.slice(6);
            const owned = await verifyCustomerOwnsLead(
              supabaseAdmin,
              business.id,
              chatId,
              tgUserId,
              leadId
            );
            if (owned) {
              await handleDealSelectionForPay({
                supabaseAdmin,
                business,
                chatId,
                lead: owned,
              });
            } else {
              await sendTelegramMessage(chatId, "Access denied: deal not linked to your account.");
            }
          } else if (cbData.startsWith("pinst:")) {
            await handleInstallmentSelectionForPay({
              supabaseAdmin,
              business,
              chatId,
              telegramUserId: tgUserId,
              installmentId: cbData.slice(6),
            });
          } else if (
            cbData.startsWith("ip:") ||
            cbData.startsWith("ipl:") ||
            cbData.startsWith("ive_paid:")
          ) {
            let leadId: string | null = null;
            let installmentId: string | null = null;

            if (cbData.startsWith("ip:")) {
              installmentId = cbData.slice(3);
              const { data: inst } = await supabaseAdmin
                .from("payment_installments")
                .select("lead_id")
                .eq("id", installmentId)
                .eq("business_id", business.id)
                .maybeSingle();
              leadId = inst?.lead_id ?? null;
            } else if (cbData.startsWith("ipl:")) {
              leadId = cbData.slice(4);
            } else {
              const [, lId, instIdRaw] = cbData.split(":");
              leadId = lId || null;
              installmentId = instIdRaw && instIdRaw !== "none" ? instIdRaw : null;
            }

            const owned = leadId
              ? await verifyCustomerOwnsLead(
                  supabaseAdmin,
                  business.id,
                  chatId,
                  tgUserId,
                  leadId
                )
              : null;

            if (owned) {
              await supabaseAdmin
                .from("conversations")
                .update({
                  intake_state: {
                    ...(conv.intake_state ?? {}),
                    awaiting_payment_proof: {
                      lead_id: owned.id,
                      installment_id: installmentId,
                      step: "amount",
                    },
                  },
                })
                .eq("id", conv.id);

              await sendTelegramMessage(
                chatId,
                `[${business.name}] Please enter the payment amount you paid (e.g. 5000), or send /cancel to abort:`
              );
            } else {
              await sendTelegramMessage(chatId, "Unable to verify deal ownership for this payment.");
            }
          } else if (cbData.startsWith("pm:")) {
            const method = cbData.slice(3) as PaymentMethod;
            const proofState = conv.intake_state?.awaiting_payment_proof;
            if (proofState?.lead_id) {
              const nextStep = method === "UPI" ? "screenshot" : "utr";
              await supabaseAdmin
                .from("conversations")
                .update({
                  intake_state: {
                    ...(conv.intake_state ?? {}),
                    awaiting_payment_proof: {
                      ...proofState,
                      step: nextStep,
                      payment_method: method,
                    },
                  },
                })
                .eq("id", conv.id);
              await sendTelegramMessage(
                chatId,
                method === "UPI"
                  ? "Method: UPI\n\nPlease upload your UPI payment screenshot (JPEG, PNG, or WebP, max 8 MB). You can optionally add your UTR in the caption."
                  : `Method: ${method}\n\nNow please enter your UTR / Transaction Reference number:`
              );
            }
          } else if (cbData === "notif:on" || cbData === "notif:off") {
            const consent = cbData === "notif:on";
            const linked = await getCustomerLinkedLeads(
              supabaseAdmin,
              business.id,
              chatId,
              tgUserId
            );
            if (linked.length > 0) {
              await supabaseAdmin
                .from("leads")
                .update({ payment_notifications_consent: consent })
                .in(
                  "id",
                  linked.map((l) => l.id)
                );
            }
            await sendTelegramMessage(
              chatId,
              `🔔 Payment reminder notifications for ${business.name} are now ${
                consent ? "ENABLED" : "DISABLED"
              }.`
            );
          }
        }
      }

      await supabaseAdmin
        .from("telegram_updates")
        .update({ status: "processed", processed_at: new Date().toISOString() })
        .eq("update_id", payload.update_id);
      return NextResponse.json({ ok: true, callbackHandled: true });
    }

    const message = payload.message;
    const incomingText = message?.text ?? message?.caption ?? "";
    const photoFileId = message?.photo?.[message.photo.length - 1]?.file_id ?? null;
    const documentMeta = message?.document ?? null;
    const voiceOrAudio = message?.voice ?? message?.audio ?? null;

    if (
      !message ||
      (!incomingText && !photoFileId && !documentMeta && !voiceOrAudio) ||
      message.from?.is_bot
    ) {
      await supabaseAdmin
        .from("telegram_updates")
        .update({ status: "processed", processed_at: new Date().toISOString() })
        .eq("update_id", payload.update_id);
      return NextResponse.json({ ok: true, ignored: true });
    }

    const chatId = String(message.chat.id);
    const userId = message.from ? String(message.from.id) : null;
    const username = message.from?.username ?? null;
    const displayName = [message.from?.first_name, message.from?.last_name]
      .filter(Boolean)
      .join(" ")
      .trim() || null;

    // Handle one-time owner Telegram linking (/start owner_<token>)
    const ownerLinkMatch = incomingText.trim().match(/^\/start\s+owner_([A-Za-z0-9_-]+)$/);
    if (ownerLinkMatch?.[1]) {
      const token = ownerLinkMatch[1];
      const { data: linkRow } = await supabaseAdmin
        .from("owner_telegram_links")
        .select("*")
        .eq("link_token", token)
        .gt("link_token_expires_at", new Date().toISOString())
        .maybeSingle();

      if (!linkRow) {
        await sendTelegramMessage(
          chatId,
          "❌ This owner linking token is invalid or expired. Please generate a new link in LeadPulse Settings → AI Daily Briefing."
        );
      } else {
        const { data: biz } = await supabaseAdmin
          .from("businesses")
          .select("name")
          .eq("id", linkRow.business_id)
          .single();

        await supabaseAdmin
          .from("owner_telegram_links")
          .update({
            telegram_user_id: userId ?? chatId,
            telegram_chat_id: chatId,
            telegram_username: username,
            is_verified: true,
            verified_at: new Date().toISOString(),
            link_token: null,
            link_token_expires_at: null,
          })
          .eq("id", linkRow.id);

        await sendTelegramMessage(
          chatId,
          `✅ Verified! Your Telegram account is now linked as the owner of ${
            biz?.name || "your business"
          } for Daily Business Briefings.`
        );
      }

      await supabaseAdmin
        .from("telegram_updates")
        .update({ status: "processed", processed_at: new Date().toISOString() })
        .eq("update_id", payload.update_id);
      return NextResponse.json({ ok: true, ownerLinked: Boolean(linkRow) });
    }

    // Handle /businesses and /switch before requiring a single active business
    const firstWord = incomingText.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
    if (firstWord === "/businesses" || firstWord === "/switch") {
      await sendBusinessSelector(supabaseAdmin, chatId, userId);
      await supabaseAdmin
        .from("telegram_updates")
        .update({ status: "processed", processed_at: new Date().toISOString() })
        .eq("update_id", payload.update_id);
      return NextResponse.json({ ok: true, businessSelectorShown: true });
    }

    // Resolve business context strictly via opaque deep-link token or telegram_chat_context
    const startMatch = incomingText.trim().match(/^\/start\s+([A-Za-z0-9_-]+)/);
    const ctxRes = await resolveActiveBusinessContext({
      supabaseAdmin,
      chatId,
      telegramUserId: userId,
      username,
      startToken: startMatch?.[1] ?? null,
    });

    if (ctxRes.status === "invalid_token") {
      await sendTelegramMessage(
        chatId,
        "❌ This business link is invalid or has been revoked. Please request a fresh link from the business."
      );
      await supabaseAdmin
        .from("telegram_updates")
        .update({ status: "processed", processed_at: new Date().toISOString() })
        .eq("update_id", payload.update_id);
      return NextResponse.json({ ok: true, invalidToken: true });
    }

    if (ctxRes.status === "confirm_switch") {
      await sendTelegramMessageWithButtons(
        chatId,
        `You are switching to ${ctxRes.targetBusiness.name}${
          ctxRes.currentBusinessName ? ` (currently in ${ctxRes.currentBusinessName})` : ""
        }. Continue?`,
        [
          [
            {
              text: `✅ Continue to ${ctxRes.targetBusiness.name}`,
              callback_data: `sw_confirm:${ctxRes.targetBusiness.id}`,
            },
          ],
          [{ text: "❌ Stay in Current Business", callback_data: "sw_cancel" }],
        ]
      );
      await supabaseAdmin
        .from("telegram_updates")
        .update({ status: "processed", processed_at: new Date().toISOString() })
        .eq("update_id", payload.update_id);
      return NextResponse.json({ ok: true, confirmSwitch: true });
    }

    if (ctxRes.status === "needs_selection") {
      await sendBusinessSelector(
        supabaseAdmin,
        chatId,
        userId,
        "You have interacted with multiple businesses. Please select which business you want to message:"
      );
      await supabaseAdmin
        .from("telegram_updates")
        .update({ status: "processed", processed_at: new Date().toISOString() })
        .eq("update_id", payload.update_id);
      return NextResponse.json({ ok: true, needsSelection: true });
    }

    const business = ctxRes.business;
    const conversation = await getOrCreateBusinessConversation({
      supabaseAdmin,
      businessId: business.id,
      chatId,
      userId,
      username,
      displayName,
    });

    // Check if user sent /cancel first
    if (incomingText.trim().toLowerCase() === "/cancel") {
      await handleCustomerCommand({
        supabaseAdmin,
        business,
        conversation,
        chatId,
        telegramUserId: userId,
        commandText: "/cancel",
      });
      await supabaseAdmin
        .from("telegram_updates")
        .update({ status: "processed", processed_at: new Date().toISOString() })
        .eq("update_id", payload.update_id);
      return NextResponse.json({ ok: true, cancelled: true });
    }

    // Handle multi-step payment proof submission flow
    if (conversation.intake_state?.awaiting_payment_proof?.lead_id) {
      await handleProofSubmissionStep({
        supabaseAdmin,
        business,
        conversation,
        chatId,
        telegramUserId: userId,
        incomingText,
        photoFileId,
        documentMeta,
        messageId: String(message.message_id),
        updateId: payload.update_id,
      });

      await supabaseAdmin
        .from("telegram_updates")
        .update({ status: "processed", processed_at: new Date().toISOString() })
        .eq("update_id", payload.update_id);
      return NextResponse.json({ ok: true, paymentProofStepHandled: true });
    }

    // Handle customer slash commands
    const customerSlashCommands = new Set([
      "/start",
      "/help",
      "/businesses",
      "/switch",
      "/currentbusiness",
      "/mydeals",
      "/payments",
      "/balance",
      "/pay",
      "/status",
      "/receipt",
      "/support",
      "/notifications",
    ]);

    if (customerSlashCommands.has(firstWord)) {
      await handleCustomerCommand({
        supabaseAdmin,
        business,
        conversation,
        chatId,
        telegramUserId: userId,
        commandText: incomingText,
      });

      await supabaseAdmin
        .from("telegram_updates")
        .update({ status: "processed", processed_at: new Date().toISOString() })
        .eq("update_id", payload.update_id);
      return NextResponse.json({ ok: true, commandHandled: firstWord });
    }

    // Handle Voice-to-Lead AI (message.voice / message.audio)
    let effectiveIncomingText = incomingText || "[Customer sent an attachment]";
    let voiceMetadata: Record<string, unknown> | undefined;

    if (voiceOrAudio && !incomingText) {
      const mediaType = message.voice ? "voice" : "audio";
      const voiceRes = await processTelegramVoiceNote({
        fileId: voiceOrAudio.file_id,
        declaredMimeType: voiceOrAudio.mime_type,
        declaredFileSize: voiceOrAudio.file_size,
        durationSec: voiceOrAudio.duration,
        businessName: business.name,
        services: business.services,
        businessId: business.id,
        conversationId: conversation.id,
        messageId: String(message.message_id),
      });

      if (!voiceRes.ok || !voiceRes.extraction) {
        // Save voice attempt (and any stored audio) without pretending it was understood
        await supabaseAdmin.from("conversation_messages").insert({
          business_id: business.id,
          conversation_id: conversation.id,
          direction: "inbound",
          sender_type: "customer",
          content: "[Voice note could not be processed]",
          external_message_id: String(message.message_id),
          external_update_id: payload.update_id,
          delivery_status: "received",
          metadata: {
            message_type: "voice",
            media_type: mediaType,
            storage_bucket: voiceRes.storageBucket ?? null,
            storage_path: voiceRes.storagePath ?? null,
            mime_type: voiceRes.mimeType ?? voiceOrAudio.mime_type ?? null,
            duration: voiceOrAudio.duration ?? null,
            duration_sec: voiceOrAudio.duration ?? null,
            file_size: voiceRes.fileSize ?? voiceOrAudio.file_size ?? null,
            processing_status: voiceRes.processingStatus,
            failure_stage: voiceRes.stage ?? null,
            error: voiceRes.error ?? null,
          },
        });

        if (conversation.agent_mode !== "human") {
          const fallbackReply =
            voiceRes.userMessage ||
            "Sorry, I couldn't understand that voice note. Please type your enquiry and I'll help right away!";
          await sendTelegramMessage(chatId, fallbackReply);
          await supabaseAdmin.from("conversation_messages").insert({
            business_id: business.id,
            conversation_id: conversation.id,
            direction: "outbound",
            sender_type: "ai",
            content: fallbackReply,
            delivery_status: "sent",
            metadata: { type: "voice_error_fallback" },
          });
        }

        await supabaseAdmin
          .from("telegram_updates")
          .update({ status: "processed", processed_at: new Date().toISOString() })
          .eq("update_id", payload.update_id);
        return NextResponse.json({ ok: true, voiceFailed: true });
      }

      effectiveIncomingText = voiceRes.extraction.transcript;
      voiceMetadata = {
        message_type: "voice",
        media_type: mediaType,
        storage_bucket: voiceRes.storageBucket ?? null,
        storage_path: voiceRes.storagePath ?? null,
        mime_type: voiceRes.mimeType ?? voiceOrAudio.mime_type ?? null,
        duration: voiceOrAudio.duration ?? null,
        duration_sec: voiceOrAudio.duration ?? null,
        file_size: voiceRes.fileSize ?? voiceOrAudio.file_size ?? null,
        processing_status: "ready",
        transcript: voiceRes.extraction.transcript,
        detected_language: voiceRes.extraction.detected_language,
        extracted_fields: {
          service_interest: voiceRes.extraction.service_interest ?? null,
          quantity: voiceRes.extraction.quantity ?? null,
          urgency: voiceRes.extraction.urgency ?? null,
          location: voiceRes.extraction.location ?? null,
          budget: voiceRes.extraction.budget ?? null,
          customer_name: voiceRes.extraction.customer_name ?? null,
        },
      };
    }

    const agentResult = await handleAgentMessage({
      supabaseAdmin,
      business,
      conversation,
      incomingText: effectiveIncomingText,
      externalMessageId: String(message.message_id),
      externalUpdateId: payload.update_id,
      senderDisplayName: displayName,
      senderUsername: username,
      extraMessageMetadata: voiceMetadata,
    });

    if (agentResult.replyText) {
      const sendRes = await sendTelegramMessage(chatId, agentResult.replyText);
      await supabaseAdmin
        .from("conversation_messages")
        .update({
          delivery_status: sendRes.ok ? "sent" : "failed",
          external_message_id: sendRes.messageId ?? null,
        })
        .eq("conversation_id", conversation.id)
        .eq("direction", "outbound")
        .eq("delivery_status", "pending");
    }

    await supabaseAdmin
      .from("telegram_updates")
      .update({ status: "processed", processed_at: new Date().toISOString() })
      .eq("update_id", payload.update_id);

    return NextResponse.json({
      ok: true,
      leadId: agentResult.leadId,
      humanModeActive: agentResult.humanModeActive,
      usedFallback: agentResult.usedFallback,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Webhook processing error";
    await supabaseAdmin
      .from("telegram_updates")
      .update({ status: "failed", error: msg, processed_at: new Date().toISOString() })
      .eq("update_id", payload.update_id);

    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
