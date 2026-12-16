import type { SupabaseClient } from "@supabase/supabase-js";
import { calculateDealFinancials } from "@/lib/metrics/payments";
import {
  sendTelegramMessage,
  sendTelegramMessageWithButtons,
  sendTelegramPhoto,
  sendTelegramPhotoFile,
} from "@/lib/telegram/client";
import { formatCurrency } from "@/lib/utils";
import type {
  Business,
  BusinessPaymentSettings,
  Lead,
  PaymentInstallment,
  PaymentRecord,
} from "@/types/database";

export type ReminderType = "D-4" | "D-3" | "D-2" | "D-1" | "D0" | "overdue" | "manual";

export function getDateInTimezone(date: Date, timezone = "Asia/Kolkata"): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const y = parts.find((p) => p.type === "year")?.value ?? "2026";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function getTimeInTimezone(date: Date, timezone = "Asia/Kolkata"): string {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(date);
    const h = parts.find((p) => p.type === "hour")?.value ?? "00";
    const m = parts.find((p) => p.type === "minute")?.value ?? "00";
    return `${h}:${m}`;
  } catch {
    return "10:00";
  }
}

export function getReminderTypeForDueDate(
  dueDateStr: string,
  todayStr: string,
  includeOverdue = true
): ReminderType | null {
  const dueMs = Date.parse(`${dueDateStr}T00:00:00Z`);
  const todayMs = Date.parse(`${todayStr}T00:00:00Z`);
  if (Number.isNaN(dueMs) || Number.isNaN(todayMs)) return null;

  const diffDays = Math.round((dueMs - todayMs) / 86400000);
  if (diffDays === 4) return "D-4";
  if (diffDays === 3) return "D-3";
  if (diffDays === 2) return "D-2";
  if (diffDays === 1) return "D-1";
  if (diffDays === 0) return "D0";
  if (diffDays < 0 && includeOverdue) return "overdue";
  return null;
}

export function formatReadableDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatPaymentReminderMessage(params: {
  customerName: string;
  businessName: string;
  serviceInterest: string;
  currency: string;
  finalDealValue: number;
  amountCollected: number;
  outstandingBalance: number;
  installment?: Pick<
    PaymentInstallment,
    "installment_number" | "amount_due" | "amount_paid" | "due_date"
  > | null;
  settings?: Partial<BusinessPaymentSettings> | null;
}): string {
  const {
    customerName,
    businessName,
    serviceInterest,
    currency,
    finalDealValue,
    amountCollected,
    outstandingBalance,
    installment,
    settings,
  } = params;

  const cleanName = customerName.replace(" (Demo)", "").trim();
  const lines: string[] = [
    `Hi ${cleanName}!`,
    "",
    `This is a payment reminder from ${businessName} regarding your ${serviceInterest}.`,
    "",
    `Agreed Deal: ${formatCurrency(finalDealValue, currency)}`,
    `Received: ${formatCurrency(amountCollected, currency)}`,
    `Remaining Balance: ${formatCurrency(outstandingBalance, currency)}`,
  ];

  if (installment) {
    const instRemaining = Math.max(
      (Number(installment.amount_due) || 0) - (Number(installment.amount_paid) || 0),
      0
    );
    lines.push(
      "",
      `Next Installment (#${installment.installment_number}): ${formatCurrency(
        instRemaining,
        currency
      )}`,
      `Due Date: ${formatReadableDate(installment.due_date)}`
    );
  }

  const hasUpi =
    Boolean(settings?.upi_enabled) &&
    Boolean(settings?.include_upi_in_reminders ?? true) &&
    Boolean(settings?.upi_id?.trim());

  const hasBank =
    Boolean(settings?.bank_enabled) &&
    Boolean(settings?.include_bank_in_reminders ?? true) &&
    Boolean(settings?.bank_account_number?.trim()) &&
    Boolean(settings?.bank_ifsc_code?.trim());

  if (hasUpi || hasBank) {
    lines.push("", "Payment Options:");
  }

  if (hasUpi) {
    lines.push("", `UPI ID: ${settings!.upi_id!.trim()}`);
    if (settings?.upi_payee_name?.trim()) {
      lines.push(`Payee Name: ${settings.upi_payee_name.trim()}`);
    }
  }

  if (hasBank) {
    lines.push("", "Bank Details:");
    if (settings?.bank_account_holder?.trim()) {
      lines.push(`Account Holder: ${settings.bank_account_holder.trim()}`);
    }
    if (settings?.bank_name?.trim()) {
      lines.push(`Bank: ${settings.bank_name.trim()}`);
    }
    lines.push(`Account Number: ${settings!.bank_account_number!.trim()}`);
    lines.push(`IFSC: ${settings!.bank_ifsc_code!.trim()}`);
    if (settings?.bank_branch?.trim()) {
      lines.push(`Branch: ${settings.bank_branch.trim()}`);
    }
    if (settings?.bank_account_type?.trim()) {
      lines.push(`Account Type: ${settings.bank_account_type.trim()}`);
    }
  }

  lines.push(
    "",
    'Please tap "I\'ve Paid" below and share your payment confirmation / UTR after completing the transaction.',
    "",
    "Thank you!"
  );

  return lines.join("\n");
}

export function formatFinalThankYouMessage(params: {
  customerName: string;
  businessName: string;
  serviceInterest: string;
  currency: string;
  finalPaymentAmount: number;
  finalDealValue: number;
  amountCollected: number;
}): string {
  const cleanName = params.customerName.replace(" (Demo)", "").trim();
  return [
    `🎉 Thank You, ${cleanName}!`,
    "",
    `We have successfully recorded your final payment of ${formatCurrency(
      params.finalPaymentAmount,
      params.currency
    )}.`,
    "",
    `Your ${params.serviceInterest} deal with ${params.businessName} is now fully paid.`,
    "",
    "Payment Summary:",
    `Total Deal Amount: ${formatCurrency(params.finalDealValue, params.currency)}`,
    `Total Received: ${formatCurrency(params.amountCollected, params.currency)}`,
    `Outstanding Balance: ${formatCurrency(0, params.currency)}`,
    "",
    "Your payment plan is complete.",
    "",
    `Thank you for choosing ${params.businessName}! We truly appreciate your business.`,
  ].join("\n");
}

export async function sendPaymentReminderForLead(params: {
  supabaseAdmin: SupabaseClient;
  business: Business;
  lead: Lead;
  installment?: PaymentInstallment | null;
  reminderDate: string;
  reminderType: ReminderType;
  settings: BusinessPaymentSettings | null;
  payments: PaymentRecord[];
  installments: PaymentInstallment[];
  senderSource?: "cron" | "manual" | "retry";
  confirmResend?: boolean;
  cooldownSeconds?: number;
}): Promise<{
  ok: boolean;
  reminderText: string;
  deliveredViaTelegram: boolean;
  duplicateSkipped?: boolean;
  cooldownActive?: boolean;
  retryAfterSeconds?: number;
  error?: string;
}> {
  const {
    supabaseAdmin,
    business,
    lead,
    installment,
    reminderDate,
    reminderType,
    settings,
    payments,
    installments,
    senderSource = reminderType === "manual" ? "manual" : "cron",
    confirmResend = false,
    cooldownSeconds = 300,
  } = params;

  const financials = calculateDealFinancials(lead, payments, installments);
  const reminderText = formatPaymentReminderMessage({
    customerName: lead.full_name,
    businessName: business.name,
    serviceInterest: lead.service_interest,
    currency: business.currency,
    finalDealValue: financials.finalDealValue,
    amountCollected: financials.amountCollected,
    outstandingBalance: financials.outstandingBalance,
    installment,
    settings,
  });

  const isManual = reminderType === "manual";
  const effectiveReminderType = isManual
    ? `manual:${new Date().toISOString().slice(11, 19)}`
    : reminderType;
  const logicalSendId = `${business.id}:${installment?.id || lead.id}:${reminderDate}:${effectiveReminderType}:telegram`;

  // Manual resend cooldown protection (prevents accidental repeated sending)
  if (isManual && !confirmResend && cooldownSeconds > 0) {
    const cutoffIso = new Date(Date.now() - cooldownSeconds * 1000).toISOString();
    const { data: recentManual } = await supabaseAdmin
      .from("payment_reminder_logs")
      .select("sent_at")
      .eq("business_id", business.id)
      .eq("lead_id", lead.id)
      .eq("status", "sent")
      .like("reminder_type", "manual%")
      .gte("sent_at", cutoffIso)
      .order("sent_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recentManual?.sent_at) {
      const elapsedSec = Math.floor(
        (Date.now() - new Date(recentManual.sent_at).getTime()) / 1000
      );
      const retryAfterSeconds = Math.max(cooldownSeconds - elapsedSec, 1);
      return {
        ok: false,
        reminderText,
        deliveredViaTelegram: false,
        cooldownActive: true,
        retryAfterSeconds,
        error: `A reminder was sent ${elapsedSec}s ago. Please confirm resend to send again within ${cooldownSeconds}s.`,
      };
    }
  }

  // Check idempotency for scheduled reminders (never skip explicit manual owner triggers)
  let existingLogId: string | null = null;
  if (installment && !isManual) {
    const { data: existingLog } = await supabaseAdmin
      .from("payment_reminder_logs")
      .select("id, status, retry_count")
      .eq("installment_id", installment.id)
      .eq("reminder_date", reminderDate)
      .eq("reminder_type", effectiveReminderType)
      .eq("channel", "telegram")
      .maybeSingle();

    if (existingLog?.status === "sent") {
      return {
        ok: true,
        reminderText,
        deliveredViaTelegram: true,
        duplicateSkipped: true,
      };
    }

    if (existingLog) {
      existingLogId = existingLog.id;
    } else {
      const { data: insertedLog, error: logErr } = await supabaseAdmin
        .from("payment_reminder_logs")
        .insert({
          business_id: business.id,
          lead_id: lead.id,
          installment_id: installment.id,
          reminder_date: reminderDate,
          reminder_type: effectiveReminderType,
          channel: "telegram",
          status: "pending",
          logical_send_id: logicalSendId,
          sender_source: senderSource,
        })
        .select("id")
        .single();

      if (logErr) {
        if (logErr.code === "23505") {
          return { ok: true, reminderText, deliveredViaTelegram: true, duplicateSkipped: true };
        }
        return { ok: false, reminderText, deliveredViaTelegram: false, error: logErr.message };
      }
      existingLogId = insertedLog.id;
    }
  } else {
    const { data: insertedLog } = await supabaseAdmin
      .from("payment_reminder_logs")
      .insert({
        business_id: business.id,
        lead_id: lead.id,
        installment_id: installment?.id ?? null,
        reminder_date: reminderDate,
        reminder_type: effectiveReminderType,
        channel: "telegram",
        status: "pending",
        logical_send_id: logicalSendId,
        sender_source: senderSource,
      })
      .select("id")
      .single();
    existingLogId = insertedLog?.id ?? null;
  }

  // Find linked Telegram conversation
  const { data: conversation } = await supabaseAdmin
    .from("conversations")
    .select("id, external_chat_id")
    .eq("lead_id", lead.id)
    .eq("business_id", business.id)
    .eq("channel", "telegram")
    .limit(1)
    .maybeSingle();

  if (!conversation?.external_chat_id) {
    if (existingLogId) {
      await supabaseAdmin
        .from("payment_reminder_logs")
        .update({
          status: "skipped",
          error_message: "No linked Telegram chat for customer",
        })
        .eq("id", existingLogId);
    }
    return {
      ok: false,
      reminderText,
      deliveredViaTelegram: false,
      error: "No linked Telegram chat for customer",
    };
  }

  // Send message with "I've Paid" inline button (Telegram callback_data max 64 bytes)
  const callbackData = installment?.id ? `ip:${installment.id}` : `ipl:${lead.id}`;
  const sendRes = await sendTelegramMessageWithButtons(
    conversation.external_chat_id,
    reminderText,
    [[{ text: "✅ I've Paid", callback_data: callbackData }]]
  );

  // Attach UPI QR photo if configured and enabled (download server-side from private bucket)
  if (
    sendRes.ok &&
    settings?.upi_enabled &&
    settings?.include_upi_in_reminders &&
    settings?.attach_upi_qr_in_reminders &&
    settings?.upi_qr_path
  ) {
    const caption = `UPI QR for ${business.name}${settings.upi_id ? ` (${settings.upi_id})` : ""}`;
    const { data: fileBlob } = await supabaseAdmin.storage
      .from("payment-qr-codes")
      .download(settings.upi_qr_path);

    if (fileBlob) {
      const filename = settings.upi_qr_path.split("/").pop() || "upi-qr.png";
      await sendTelegramPhotoFile(conversation.external_chat_id, fileBlob, filename, caption);
    } else {
      const { data: signed } = await supabaseAdmin.storage
        .from("payment-qr-codes")
        .createSignedUrl(settings.upi_qr_path, 300);
      if (signed?.signedUrl) {
        await sendTelegramPhoto(conversation.external_chat_id, signed.signedUrl, caption);
      }
    }
  }

  // Record in conversation_messages with automation attribution
  await supabaseAdmin.from("conversation_messages").insert({
    business_id: business.id,
    conversation_id: conversation.id,
    direction: "outbound",
    sender_type: "automation",
    content: reminderText,
    external_message_id: sendRes.messageId ?? null,
    delivery_status: sendRes.ok ? "sent" : "failed",
    metadata: { type: "payment_reminder", reminder_type: reminderType, sender_source: senderSource },
  });

  if (existingLogId) {
    if (sendRes.ok) {
      await supabaseAdmin
        .from("payment_reminder_logs")
        .update({
          status: "sent",
          telegram_message_id: sendRes.messageId ?? null,
          sent_at: new Date().toISOString(),
          error_message: null,
        })
        .eq("id", existingLogId);
    } else {
      const { data: curr } = await supabaseAdmin
        .from("payment_reminder_logs")
        .select("retry_count")
        .eq("id", existingLogId)
        .single();
      await supabaseAdmin
        .from("payment_reminder_logs")
        .update({
          status: "failed",
          error_message: sendRes.error ?? "Telegram send failed",
          retry_count: (curr?.retry_count ?? 0) + 1,
        })
        .eq("id", existingLogId);
    }
  }

  return {
    ok: sendRes.ok,
    reminderText,
    deliveredViaTelegram: sendRes.ok,
    error: sendRes.error,
  };
}

export async function triggerFinalThankYouIfEligible(params: {
  supabaseAdmin: SupabaseClient;
  business: Business;
  lead: Lead;
  finalPaymentAmount: number;
  payments: PaymentRecord[];
  installments: PaymentInstallment[];
}): Promise<{ sent: boolean; reason?: string }> {
  const { supabaseAdmin, business, lead, finalPaymentAmount, payments, installments } = params;

  const financials = calculateDealFinancials(lead, payments, installments);
  if (financials.finalDealValue <= 0 || financials.outstandingBalance > 0) {
    return { sent: false, reason: "Outstanding balance is not zero" };
  }

  const allInstallmentsPaid =
    installments.length === 0 ||
    installments.every(
      (i) =>
        i.status === "paid" ||
        Math.max((Number(i.amount_due) || 0) - (Number(i.amount_paid) || 0), 0) <= 0.01
    );

  if (!allInstallmentsPaid) {
    return { sent: false, reason: "Not all installments are paid" };
  }

  const { data: settings } = await supabaseAdmin
    .from("business_payment_settings")
    .select("final_thank_you_enabled")
    .eq("business_id", business.id)
    .maybeSingle();

  if (settings && settings.final_thank_you_enabled === false) {
    return { sent: false, reason: "Final thank-you notifications disabled" };
  }

  const { data: conversation } = await supabaseAdmin
    .from("conversations")
    .select("id, external_chat_id")
    .eq("lead_id", lead.id)
    .eq("business_id", business.id)
    .eq("channel", "telegram")
    .limit(1)
    .maybeSingle();

  if (!conversation?.external_chat_id) {
    return { sent: false, reason: "No linked Telegram chat" };
  }

  // Idempotent insert check via unique constraint on (lead_id, notification_type, channel)
  const { data: existingLog } = await supabaseAdmin
    .from("deal_thank_you_logs")
    .select("id, status")
    .eq("lead_id", lead.id)
    .eq("notification_type", "final_payment_thank_you")
    .eq("channel", "telegram")
    .maybeSingle();

  if (existingLog?.status === "sent") {
    return { sent: false, reason: "Already sent" };
  }

  const thankYouText = formatFinalThankYouMessage({
    customerName: lead.full_name,
    businessName: business.name,
    serviceInterest: lead.service_interest,
    currency: business.currency,
    finalPaymentAmount,
    finalDealValue: financials.finalDealValue,
    amountCollected: financials.amountCollected,
  });

  const tgRes = await sendTelegramMessage(conversation.external_chat_id, thankYouText);

  if (existingLog) {
    await supabaseAdmin
      .from("deal_thank_you_logs")
      .update({
        status: tgRes.ok ? "sent" : "failed",
        telegram_message_id: tgRes.messageId ?? null,
        error_message: tgRes.error ?? null,
        sent_at: new Date().toISOString(),
      })
      .eq("id", existingLog.id);
  } else {
    await supabaseAdmin.from("deal_thank_you_logs").insert({
      business_id: business.id,
      lead_id: lead.id,
      notification_type: "final_payment_thank_you",
      channel: "telegram",
      status: tgRes.ok ? "sent" : "failed",
      telegram_message_id: tgRes.messageId ?? null,
      error_message: tgRes.error ?? null,
    });
  }

  if (tgRes.ok) {
    await supabaseAdmin.from("conversation_messages").insert({
      business_id: business.id,
      conversation_id: conversation.id,
      direction: "outbound",
      sender_type: "automation",
      content: thankYouText,
      external_message_id: tgRes.messageId ?? null,
      delivery_status: "sent",
      metadata: { type: "final_payment_thank_you" },
    });

    await supabaseAdmin.from("lead_activities").insert({
      business_id: business.id,
      lead_id: lead.id,
      activity_type: "final_thank_you_sent",
      title: "Final payment thank-you sent via Telegram",
      description: `Deal fully paid (${formatCurrency(
        financials.finalDealValue,
        business.currency
      )})`,
    });
  }

  return { sent: tgRes.ok, reason: tgRes.error };
}

export async function runDailyPaymentReminders(
  supabaseAdmin: SupabaseClient,
  nowDate: Date = new Date()
): Promise<{
  processedBusinesses: number;
  remindersSent: number;
  remindersSkipped: number;
  remindersFailed: number;
}> {
  let processedBusinesses = 0;
  let remindersSent = 0;
  let remindersSkipped = 0;
  let remindersFailed = 0;

  const { data: settingsRows } = await supabaseAdmin
    .from("business_payment_settings")
    .select("*")
    .eq("auto_reminders_enabled", true);

  for (const settings of (settingsRows ?? []) as BusinessPaymentSettings[]) {
    const tz = settings.timezone || "Asia/Kolkata";
    const todayStr = getDateInTimezone(nowDate, tz);
    const currentHm = getTimeInTimezone(nowDate, tz);

    // Only trigger at or after the business's configured reminder_time
    if (currentHm < (settings.reminder_time || "10:00")) {
      continue;
    }

    const { data: business } = await supabaseAdmin
      .from("businesses")
      .select("*")
      .eq("id", settings.business_id)
      .single();
    if (!business) continue;
    processedBusinesses++;

    const { data: installments } = await supabaseAdmin
      .from("payment_installments")
      .select("*")
      .eq("business_id", business.id)
      .neq("status", "paid");

    for (const inst of (installments ?? []) as PaymentInstallment[]) {
      const remaining = Math.max(
        (Number(inst.amount_due) || 0) - (Number(inst.amount_paid) || 0),
        0
      );
      if (remaining <= 0.01) {
        remindersSkipped++;
        continue;
      }

      // Do not send past-due reminders for installments created after the due date
      const instCreatedDate = getDateInTimezone(new Date(inst.created_at), tz);
      if (inst.due_date < instCreatedDate && inst.due_date < todayStr) {
        remindersSkipped++;
        continue;
      }

      const reminderType = getReminderTypeForDueDate(
        inst.due_date,
        todayStr,
        settings.overdue_reminders_enabled
      );
      if (!reminderType) {
        continue;
      }

      const [{ data: lead }, { data: payments }, { data: allLeadInst }] = await Promise.all([
        supabaseAdmin.from("leads").select("*").eq("id", inst.lead_id).single(),
        supabaseAdmin.from("payments").select("*").eq("lead_id", inst.lead_id),
        supabaseAdmin
          .from("payment_installments")
          .select("*")
          .eq("lead_id", inst.lead_id)
          .order("installment_number", { ascending: true }),
      ]);

      if (!lead || lead.payment_notifications_consent === false || lead.status === "Lost") {
        remindersSkipped++;
        continue;
      }

      const res = await sendPaymentReminderForLead({
        supabaseAdmin,
        business: business as Business,
        lead: lead as Lead,
        installment: inst,
        reminderDate: todayStr,
        reminderType,
        settings,
        payments: (payments ?? []) as PaymentRecord[],
        installments: (allLeadInst ?? []) as PaymentInstallment[],
      });

      if (res.duplicateSkipped) {
        remindersSkipped++;
      } else if (res.ok) {
        remindersSent++;
      } else {
        remindersFailed++;
      }
    }
  }

  return {
    processedBusinesses,
    remindersSent,
    remindersSkipped,
    remindersFailed,
  };
}
