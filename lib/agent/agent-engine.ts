import { GoogleGenAI } from "@google/genai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { agentOutputSchema, type AgentStructuredOutput } from "@/schemas";
import { calculateLeadScore } from "@/lib/ai/scoring";
import { calculateDealFinancials } from "@/lib/metrics/payments";
import type {
  Business,
  Conversation,
  ConversationMessage,
  IntakeState,
  Lead,
  PaymentInstallment,
  PaymentRecord,
  UrgencyLevel,
} from "@/types/database";

export interface HandleAgentMessageParams {
  supabaseAdmin: SupabaseClient;
  business: Business;
  conversation: Conversation;
  incomingText: string;
  externalMessageId?: string | null;
  externalUpdateId?: number | null;
  senderDisplayName?: string | null;
  senderUsername?: string | null;
  extraMessageMetadata?: Record<string, unknown>;
}

export interface HandleAgentMessageResult {
  replyText: string | null; // null if human mode is active (AI does not auto-reply)
  leadId: string | null;
  usedFallback: boolean;
  humanModeActive: boolean;
}

function buildDeterministicFallback(
  business: Business,
  state: IntakeState,
  incomingText: string
): AgentStructuredOutput {
  const lower = incomingText.toLowerCase();
  const nextState = { ...state };

  if (lower.includes("human") || lower.includes("agent") || lower.includes("manager") || lower.includes("call me")) {
    return {
      reply_text: `[Automated Intake] I've notified a team member at ${business.name} to take over this chat. They will reply here shortly.`,
      detected_intent: "human_handover",
      request_human: true,
      missing_fields: [],
      ready_to_create_lead: Boolean(nextState.service_interest),
      lead_summary: "Customer requested a human representative.",
      recommended_action: "Assign human team member in Unified Inbox immediately.",
    };
  }

  // Try matching a configured service
  if (!nextState.service_interest) {
    const matched = business.services.find((s) =>
      lower.includes(s.toLowerCase().split(" ")[0] ?? "")
    );
    if (matched) {
      nextState.service_interest = matched;
    } else if (incomingText.trim().length > 3) {
      nextState.service_interest = incomingText.trim().slice(0, 80);
    }
  }

  if (!nextState.service_interest) {
    return {
      reply_text: `Hi! Welcome to ${business.name}. I'm your assistant. Which service do you need help with? (${business.services.join(", ")})`,
      detected_intent: "greeting",
      missing_fields: ["service_interest", "urgency", "location", "customer_name"],
      ready_to_create_lead: false,
      request_human: false,
    };
  }

  if (!nextState.urgency) {
    if (lower.includes("today") || lower.includes("urgent") || lower.includes("asap") || lower.includes("abhi")) {
      nextState.urgency = "immediate";
    } else if (lower.includes("week")) {
      nextState.urgency = "this_week";
    }
  }

  if (!nextState.urgency) {
    return {
      reply_text: `Got it — ${nextState.service_interest}. How urgent is this for you (today, this week, or just exploring)?`,
      detected_intent: "service_enquiry",
      service_interest: nextState.service_interest,
      missing_fields: ["urgency", "location", "customer_name"],
      ready_to_create_lead: false,
      request_human: false,
    };
  }

  if (!nextState.location) {
    return {
      reply_text: "Thanks! Which area or locality do you need the service in?",
      detected_intent: "service_enquiry",
      service_interest: nextState.service_interest,
      urgency: nextState.urgency,
      missing_fields: ["location", "customer_name"],
      ready_to_create_lead: false,
      request_human: false,
    };
  }

  if (!nextState.customer_name) {
    return {
      reply_text: "May I have your name so our team can record your enquiry?",
      detected_intent: "service_enquiry",
      service_interest: nextState.service_interest,
      urgency: nextState.urgency,
      location: nextState.location,
      missing_fields: ["customer_name"],
      ready_to_create_lead: true,
      request_human: false,
    };
  }

  return {
    reply_text: `Thank you, ${nextState.customer_name}! Your enquiry for ${nextState.service_interest} in ${nextState.location} has been recorded for ${business.name}. Our team will follow up shortly.`,
    detected_intent: "booking_request",
    service_interest: nextState.service_interest,
    urgency: nextState.urgency,
    location: nextState.location,
    customer_name: nextState.customer_name,
    missing_fields: [],
    lead_summary: `${nextState.customer_name} enquired about ${nextState.service_interest} in ${nextState.location}.`,
    ready_to_create_lead: true,
    request_human: false,
    recommended_action: "Follow up promptly to confirm appointment details.",
  };
}

async function runGeminiAgent(
  business: Business,
  history: ConversationMessage[],
  intakeState: IntakeState,
  incomingText: string,
  verifiedPaymentContext: string | null = null
): Promise<{ output: AgentStructuredOutput; usedFallback: boolean }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      output: buildDeterministicFallback(business, intakeState, incomingText),
      usedFallback: true,
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";

    const historyText = history
      .slice(-12)
      .map((m) => `${m.sender_type.toUpperCase()}: ${m.content}`)
      .join("\n");

    const systemPrompt = `You are the AI sales receptionist for "${business.name}" (${business.industry}).
Location: ${business.location ?? "Local service area"}.
Services offered: ${business.services.join(", ")}.
Preferred language: ${business.preferred_language}. Support English, Hindi, and Hinglish naturally based on the customer's language.
Tone: ${business.preferred_tone}.
Typical deal range: ${business.currency} ${business.typical_min_value} - ${business.typical_max_value}.

STRICT RULES:
1. Ask ONE concise question at a time.
2. NEVER ask for information already present in KNOWN_INTAKE_STATE.
3. NEVER invent exact pricing, discounts, or technician slot guarantees. Say the team will confirm exact pricing/slots.
4. NEVER claim a booking or deal is confirmed/finalized. Even if the customer asks to book or says "confirm", state that the enquiry is recorded and pending business-owner confirmation.
5. Keep lead_summary, extracted fields, and recommended_action strictly consistent with what the customer actually stated.
6. NEVER mark payments as received, modify deal prices, or offer discounts on your own. If the customer asks about payment status, ONLY share the VERIFIED_PAYMENT_STATUS below (if present) and never expose any other customer's information.
7. Phone number is OPTIONAL for Telegram customers; do not demand it.
8. If the customer asks for a human/manager/agent, set request_human=true.
9. Set ready_to_create_lead=true once you have at least service_interest and one qualifying detail (urgency, location, or budget).

VERIFIED_PAYMENT_STATUS_FOR_THIS_CUSTOMER:
${verifiedPaymentContext || "No verified deal or payment record exists yet for this customer."}

KNOWN_INTAKE_STATE:
${JSON.stringify(intakeState)}

RECENT_CONVERSATION:
${historyText || "(no prior messages)"}

CUSTOMER_NEW_MESSAGE:
${incomingText}

Return ONLY valid JSON matching this schema:
{
  "reply_text": "string",
  "detected_intent": "service_enquiry|price_enquiry|urgent_repair|booking_request|human_handover|greeting|general_question|other",
  "service_interest": "string or null",
  "urgency": "immediate|this_week|this_month|exploring|null",
  "location": "string or null",
  "budget": "string or null",
  "estimated_value": number or null,
  "customer_name": "string or null",
  "phone": "string or null",
  "missing_fields": ["string"],
  "lead_summary": "string or null",
  "ready_to_create_lead": boolean,
  "request_human": boolean,
  "recommended_action": "string or null",
  "purchase_intent_signal": number (0-30),
  "engagement_signal": number (0-20),
  "evidence": ["string"]
}`;

    const response = await ai.models.generateContent({
      model,
      contents: systemPrompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.3,
      },
    });

    const rawText = response.text?.trim() ?? "";
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    const parsedJson = JSON.parse(jsonMatch ? jsonMatch[0] : rawText);
    const validated = agentOutputSchema.parse(parsedJson);

    return { output: validated, usedFallback: false };
  } catch (err) {
    console.error("[LeadPulse Agent] Gemini error, using deterministic fallback:", err);
    return {
      output: buildDeterministicFallback(business, intakeState, incomingText),
      usedFallback: true,
    };
  }
}

function parseNumericBudget(budgetStr?: string | null): number | null {
  if (!budgetStr) return null;
  const cleaned = budgetStr.replace(/,/g, "");
  const match = cleaned.match(/\d+(\.\d+)?/);
  if (!match) return null;
  const val = Number(match[0]);
  return Number.isFinite(val) && val > 0 ? val : null;
}

export async function handleAgentMessage(
  params: HandleAgentMessageParams
): Promise<HandleAgentMessageResult> {
  const {
    supabaseAdmin,
    business,
    conversation,
    incomingText,
    externalMessageId,
    externalUpdateId,
    senderDisplayName,
    senderUsername,
    extraMessageMetadata,
  } = params;

  const trimmed = incomingText.trim();

  // 1. Persist inbound customer message
  await supabaseAdmin.from("conversation_messages").insert({
    business_id: business.id,
    conversation_id: conversation.id,
    direction: "inbound",
    sender_type: "customer",
    content: trimmed,
    external_message_id: externalMessageId ?? null,
    external_update_id: externalUpdateId ?? null,
    delivery_status: "received",
    metadata: {
      sender_display_name: senderDisplayName,
      sender_username: senderUsername,
      ...(extraMessageMetadata ?? {}),
    },
  });

  // Update conversation metadata
  await supabaseAdmin
    .from("conversations")
    .update({
      last_message_at: new Date().toISOString(),
      unread_count: (conversation.unread_count ?? 0) + 1,
      customer_name: conversation.customer_name || senderDisplayName || null,
      external_username: conversation.external_username || senderUsername || null,
    })
    .eq("id", conversation.id);

  // 2. If Human takeover mode is active, do NOT send automatic AI reply
  if (conversation.agent_mode === "human") {
    return {
      replyText: null,
      leadId: conversation.lead_id,
      usedFallback: false,
      humanModeActive: true,
    };
  }

  // 3. Handle explicit Telegram slash commands deterministically
  if (trimmed.startsWith("/start")) {
    const welcome = `Hi! Welcome to ${business.name}. I'm your AI assistant. How can I help you today?\n\nOur services:\n${business.services.map((s) => `• ${s}`).join("\n")}\n\nTell me what you need (in English, Hindi, or Hinglish), or send /help anytime.`;
    await supabaseAdmin.from("conversation_messages").insert({
      business_id: business.id,
      conversation_id: conversation.id,
      direction: "outbound",
      sender_type: "ai",
      content: welcome,
      delivery_status: "pending",
      metadata: { command: "/start" },
    });
    return {
      replyText: welcome,
      leadId: conversation.lead_id,
      usedFallback: false,
      humanModeActive: false,
    };
  }

  if (trimmed === "/help") {
    const helpText = `Here's how I can help at ${business.name}:\n• Ask about ${business.services.slice(0, 3).join(", ")}, or other services\n• Share your urgency and area so we can prioritize your request\n• Type "human" anytime to speak with a team member\n• Send /restart to start a fresh enquiry`;
    await supabaseAdmin.from("conversation_messages").insert({
      business_id: business.id,
      conversation_id: conversation.id,
      direction: "outbound",
      sender_type: "ai",
      content: helpText,
      delivery_status: "pending",
      metadata: { command: "/help" },
    });
    return {
      replyText: helpText,
      leadId: conversation.lead_id,
      usedFallback: false,
      humanModeActive: false,
    };
  }

  if (trimmed === "/restart") {
    await supabaseAdmin
      .from("conversations")
      .update({
        intake_state: { customer_name: senderDisplayName || null },
        lead_id: null,
      })
      .eq("id", conversation.id);

    const restartText = `Conversation reset! Welcome back to ${business.name}. Which service can I help you with today?`;
    await supabaseAdmin.from("conversation_messages").insert({
      business_id: business.id,
      conversation_id: conversation.id,
      direction: "outbound",
      sender_type: "ai",
      content: restartText,
      delivery_status: "pending",
      metadata: { command: "/restart" },
    });
    return {
      replyText: restartText,
      leadId: null,
      usedFallback: false,
      humanModeActive: false,
    };
  }

  // 4. Load recent conversation history
  const { data: historyRows } = await supabaseAdmin
    .from("conversation_messages")
    .select("*")
    .eq("conversation_id", conversation.id)
    .order("created_at", { ascending: true })
    .limit(20);

  const history = (historyRows ?? []) as ConversationMessage[];
  const currentState: IntakeState = {
    ...(conversation.intake_state ?? {}),
    customer_name:
      conversation.intake_state?.customer_name ||
      conversation.customer_name ||
      senderDisplayName ||
      null,
  };

  // 4b. Load verified payment status ONLY for this conversation's own linked lead
  let verifiedPaymentContext: string | null = null;
  if (conversation.lead_id) {
    const [{ data: ownLead }, { data: ownPayments }, { data: ownInstallments }] =
      await Promise.all([
        supabaseAdmin
          .from("leads")
          .select("*")
          .eq("id", conversation.lead_id)
          .eq("business_id", business.id)
          .maybeSingle(),
        supabaseAdmin
          .from("payments")
          .select("*")
          .eq("lead_id", conversation.lead_id)
          .eq("business_id", business.id),
        supabaseAdmin
          .from("payment_installments")
          .select("*")
          .eq("lead_id", conversation.lead_id)
          .eq("business_id", business.id),
      ]);

    if (ownLead) {
      const fin = calculateDealFinancials(
        ownLead as Lead,
        (ownPayments ?? []) as PaymentRecord[],
        (ownInstallments ?? []) as PaymentInstallment[]
      );
      if (fin.finalDealValue > 0 || fin.amountCollected > 0) {
        verifiedPaymentContext = `Lead Status: ${ownLead.status}, Agreed Deal: ${business.currency} ${fin.finalDealValue}, Amount Collected: ${business.currency} ${fin.amountCollected}, Remaining Balance: ${business.currency} ${fin.outstandingBalance}, Payment Status: ${fin.derivedPaymentStatus}`;
      }
    }
  }

  // 5. Run Gemini AI Agent (with deterministic fallback)
  const { output, usedFallback } = await runGeminiAgent(
    business,
    history,
    currentState,
    trimmed,
    verifiedPaymentContext
  );

  // 6. Merge extracted fields deterministically into intakeState
  const mergedState: IntakeState = {
    ...currentState,
    service_interest: output.service_interest || currentState.service_interest || null,
    urgency: (output.urgency as UrgencyLevel | null | undefined) || currentState.urgency || null,
    location: output.location || currentState.location || null,
    budget: output.budget || currentState.budget || null,
    customer_name: output.customer_name || currentState.customer_name || senderDisplayName || null,
    phone: output.phone || currentState.phone || null,
    human_requested: output.request_human || currentState.human_requested || false,
  };

  // Switch to human mode if requested
  const nextAgentMode = output.request_human ? "human" : conversation.agent_mode;

  // 7. Create or update Lead when ready_to_create_lead is true (or lead already exists)
  let leadId = conversation.lead_id;
  const shouldUpsertLead =
    Boolean(leadId) ||
    (output.ready_to_create_lead && Boolean(mergedState.service_interest));

  if (shouldUpsertLead) {
    const estValue =
      output.estimated_value ??
      parseNumericBudget(mergedState.budget) ??
      Math.round((business.typical_min_value + business.typical_max_value) / 4);

    const scored = calculateLeadScore({
      serviceInterest: mergedState.service_interest,
      urgency: mergedState.urgency,
      statedBudget: mergedState.budget,
      estimatedValue: estValue,
      typicalMinValue: business.typical_min_value,
      typicalMaxValue: business.typical_max_value,
      fullName: mergedState.customer_name || senderDisplayName || "Telegram Customer",
      phone: mergedState.phone,
      telegramUsername: senderUsername || conversation.external_username,
      location: mergedState.location,
      notes: output.lead_summary || trimmed,
      messageCount: history.length,
      aiPurchaseIntentSignal: output.purchase_intent_signal,
      aiEngagementSignal: output.engagement_signal,
      aiEvidence: output.evidence,
    });

    const nextFollowUpHours =
      mergedState.urgency === "immediate" ? 2 : mergedState.urgency === "this_week" ? 12 : 48;
    const nextFollowUpAt = new Date(Date.now() + nextFollowUpHours * 3600000).toISOString();

    if (!leadId) {
      const { data: createdLead } = await supabaseAdmin
        .from("leads")
        .insert({
          business_id: business.id,
          full_name: mergedState.customer_name || senderDisplayName || "Telegram Customer",
          phone: mergedState.phone || null,
          telegram_username: senderUsername || conversation.external_username || null,
          telegram_user_id: conversation.external_user_id || null,
          source: "telegram",
          service_interest: mergedState.service_interest || "General Enquiry",
          notes: output.lead_summary || trimmed,
          location: mergedState.location || null,
          urgency: mergedState.urgency || null,
          stated_budget: mergedState.budget || null,
          estimated_value: estValue,
          status: scored.score_band === "Hot" ? "Qualified" : "New",
          lead_score: scored.lead_score,
          score_band: scored.score_band,
          score_breakdown: scored.score_breakdown,
          ai_summary: output.lead_summary || `Telegram enquiry for ${mergedState.service_interest}.`,
          recommended_action:
            output.recommended_action || "Review Telegram conversation and follow up.",
          is_demo: business.is_demo,
          next_follow_up_at: nextFollowUpAt,
        })
        .select("id")
        .single();

      if (createdLead) {
        leadId = createdLead.id;
        mergedState.lead_created = true;

        await supabaseAdmin.from("lead_activities").insert({
          business_id: business.id,
          lead_id: createdLead.id,
          activity_type: "telegram_lead_created",
          title: "Lead qualified via Telegram AI",
          description: `Score ${scored.lead_score}/100 (${scored.score_band}) — ${mergedState.service_interest}`,
        });
      }
    } else {
      await supabaseAdmin
        .from("leads")
        .update({
          full_name: mergedState.customer_name || senderDisplayName || "Telegram Customer",
          phone: mergedState.phone || undefined,
          service_interest: mergedState.service_interest || undefined,
          location: mergedState.location || undefined,
          urgency: mergedState.urgency || undefined,
          stated_budget: mergedState.budget || undefined,
          estimated_value: estValue,
          lead_score: scored.lead_score,
          score_band: scored.score_band,
          score_breakdown: scored.score_breakdown,
          ai_summary: output.lead_summary || undefined,
          recommended_action: output.recommended_action || undefined,
        })
        .eq("id", leadId);
    }
  }

  // 8. Persist updated conversation state & outbound AI message
  await supabaseAdmin
    .from("conversations")
    .update({
      intake_state: mergedState,
      lead_id: leadId,
      agent_mode: nextAgentMode,
      customer_name: mergedState.customer_name || conversation.customer_name,
    })
    .eq("id", conversation.id);

  await supabaseAdmin.from("conversation_messages").insert({
    business_id: business.id,
    conversation_id: conversation.id,
    direction: "outbound",
    sender_type: "ai",
    content: output.reply_text,
    delivery_status: "pending",
    metadata: {
      detected_intent: output.detected_intent,
      used_fallback: usedFallback,
    },
  });

  return {
    replyText: output.reply_text,
    leadId,
    usedFallback,
    humanModeActive: false,
  };
}
