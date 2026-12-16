import { randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { calculateDealFinancials } from "@/lib/metrics/payments";
import {
  sendTelegramMessage,
  sendTelegramMessageWithButtons,
  sendTelegramPhoto,
  sendTelegramPhotoFile,
} from "@/lib/telegram/client";
import { getCustomerLinkedBusinesses } from "@/lib/telegram/context";
import { ingestTelegramPaymentScreenshot } from "@/lib/telegram/media";
import { formatCurrency } from "@/lib/utils";
import type {
  Business,
  BusinessPaymentSettings,
  Conversation,
  Lead,
  PaymentInstallment,
  PaymentMethod,
  PaymentRecord,
  PaymentVerificationRequest,
} from "@/types/database";

export const MAIN_MENU_BUTTONS = [
  [
    { text: "📋 My Deals", callback_data: "cmd:mydeals" },
    { text: "💳 My Payments", callback_data: "cmd:payments" },
  ],
  [
    { text: "💰 Check Balance", callback_data: "cmd:balance" },
    { text: "💸 Pay an Installment", callback_data: "cmd:pay" },
  ],
  [
    { text: "📸 Submit Payment Proof", callback_data: "cmd:pay" },
    { text: "🔎 Verification Status", callback_data: "cmd:status" },
  ],
  [{ text: "🏢 Switch Business", callback_data: "cmd:businesses" }],
  [{ text: "🤝 Contact Business", callback_data: "cmd:support" }],
];

export async function sendBusinessSelector(
  supabaseAdmin: SupabaseClient,
  chatId: string,
  telegramUserId: string | null,
  promptText = "Select which business you want to interact with:"
): Promise<void> {
  const businesses = await getCustomerLinkedBusinesses(supabaseAdmin, chatId, telegramUserId);
  if (businesses.length === 0) {
    await sendTelegramMessage(
      chatId,
      "You are not connected to any business yet. Please open a business's Telegram link to start."
    );
    return;
  }

  await sendTelegramMessageWithButtons(
    chatId,
    promptText,
    businesses.map((b) => [{ text: `🏢 ${b.name}`, callback_data: `sel_biz:${b.id}` }])
  );
}

export async function getCustomerLinkedLeads(
  supabaseAdmin: SupabaseClient,
  businessId: string,
  chatId: string,
  telegramUserId: string | null
): Promise<Lead[]> {
  const { data: convs } = await supabaseAdmin
    .from("conversations")
    .select("lead_id")
    .eq("business_id", businessId)
    .eq("channel", "telegram")
    .or(
      telegramUserId
        ? `external_chat_id.eq.${chatId},external_user_id.eq.${telegramUserId}`
        : `external_chat_id.eq.${chatId}`
    );

  const leadIds = new Set<string>();
  for (const c of convs ?? []) {
    if (c.lead_id) leadIds.add(c.lead_id);
  }

  if (telegramUserId) {
    const { data: directLeads } = await supabaseAdmin
      .from("leads")
      .select("id")
      .eq("business_id", businessId)
      .eq("telegram_user_id", telegramUserId);
    for (const l of directLeads ?? []) {
      leadIds.add(l.id);
    }
  }

  if (leadIds.size === 0) return [];

  const { data: leads } = await supabaseAdmin
    .from("leads")
    .select("*")
    .eq("business_id", businessId)
    .in("id", Array.from(leadIds))
    .order("created_at", { ascending: false });

  return (leads ?? []) as Lead[];
}

export async function verifyCustomerOwnsLead(
  supabaseAdmin: SupabaseClient,
  businessId: string,
  chatId: string,
  telegramUserId: string | null,
  leadId: string
): Promise<Lead | null> {
  const linked = await getCustomerLinkedLeads(supabaseAdmin, businessId, chatId, telegramUserId);
  return linked.find((l) => l.id === leadId) ?? null;
}

async function showInstallmentPaymentDetails(params: {
  supabaseAdmin: SupabaseClient;
  business: Business;
  chatId: string;
  lead: Lead;
  installment: PaymentInstallment | null;
}) {
  const { supabaseAdmin, business, chatId, lead, installment } = params;

  const [{ data: payments }, { data: allInst }, { data: settings }] = await Promise.all([
    supabaseAdmin.from("payments").select("*").eq("lead_id", lead.id),
    supabaseAdmin
      .from("payment_installments")
      .select("*")
      .eq("lead_id", lead.id)
      .order("installment_number", { ascending: true }),
    supabaseAdmin
      .from("business_payment_settings")
      .select("*")
      .eq("business_id", business.id)
      .maybeSingle(),
  ]);

  const fin = calculateDealFinancials(
    lead,
    (payments ?? []) as PaymentRecord[],
    (allInst ?? []) as PaymentInstallment[]
  );

  const amountDueNow = installment
    ? Math.max((Number(installment.amount_due) || 0) - (Number(installment.amount_paid) || 0), 0)
    : fin.outstandingBalance;

  const s = settings as BusinessPaymentSettings | null;
  const lines: string[] = [
    `💸 Payment Details — ${business.name}`,
    `Service: ${lead.service_interest}`,
    installment
      ? `Installment #${installment.installment_number} (Due ${installment.due_date})`
      : `Remaining Deal Balance`,
    `Amount Due: ${formatCurrency(amountDueNow, business.currency)}`,
  ];

  const hasUpi = Boolean(s?.upi_enabled && s?.upi_id?.trim());
  const hasBank = Boolean(
    s?.bank_enabled && s?.bank_account_number?.trim() && s?.bank_ifsc_code?.trim()
  );

  if (hasUpi) {
    lines.push("", `UPI ID: ${s!.upi_id!.trim()}`);
    if (s?.upi_payee_name?.trim()) lines.push(`Payee: ${s.upi_payee_name.trim()}`);
  }
  if (hasBank) {
    lines.push("", "Bank Transfer:");
    if (s?.bank_account_holder) lines.push(`Account Holder: ${s.bank_account_holder}`);
    if (s?.bank_name) lines.push(`Bank: ${s.bank_name}`);
    lines.push(`Account No: ${s!.bank_account_number}`);
    lines.push(`IFSC: ${s!.bank_ifsc_code}`);
  }

  if (!hasUpi && !hasBank) {
    lines.push("", "Please contact the business for payment instructions or tap \"I've Paid\" if you already paid.");
  } else {
    lines.push("", "After completing the payment, tap \"✅ I've Paid\" below to submit your screenshot and UTR.");
  }

  const callbackData = installment?.id ? `ip:${installment.id}` : `ipl:${lead.id}`;
  await sendTelegramMessageWithButtons(chatId, lines.join("\n"), [
    [{ text: "✅ I've Paid", callback_data: callbackData }],
    [{ text: "❌ Cancel", callback_data: "cmd:cancel" }],
  ]);

  if (hasUpi && s?.upi_qr_path) {
    const caption = `UPI QR — ${business.name} (${s.upi_id})`;
    const { data: blob } = await supabaseAdmin.storage
      .from("payment-qr-codes")
      .download(s.upi_qr_path);
    if (blob) {
      await sendTelegramPhotoFile(
        chatId,
        blob,
        s.upi_qr_path.split("/").pop() || "upi-qr.png",
        caption
      );
    } else {
      const { data: signed } = await supabaseAdmin.storage
        .from("payment-qr-codes")
        .createSignedUrl(s.upi_qr_path, 300);
      if (signed?.signedUrl) {
        await sendTelegramPhoto(chatId, signed.signedUrl, caption);
      }
    }
  }
}

export async function handleCustomerCommand(params: {
  supabaseAdmin: SupabaseClient;
  business: Business;
  conversation: Conversation;
  chatId: string;
  telegramUserId: string | null;
  commandText: string;
}): Promise<boolean> {
  const { supabaseAdmin, business, conversation, chatId, telegramUserId } = params;
  const cmd = params.commandText.trim().split(/\s+/)[0].toLowerCase();

  const leads = await getCustomerLinkedLeads(supabaseAdmin, business.id, chatId, telegramUserId);

  if (cmd === "/cancel" || cmd === "cmd:cancel") {
    const nextState = { ...(conversation.intake_state ?? {}) };
    delete nextState.awaiting_payment_proof;
    await supabaseAdmin
      .from("conversations")
      .update({ intake_state: nextState })
      .eq("id", conversation.id);

    await sendTelegramMessage(
      chatId,
      "Operation cancelled. Send /help anytime to see available commands."
    );
    return true;
  }

  if (cmd === "/businesses" || cmd === "/switch" || cmd === "cmd:businesses") {
    await sendBusinessSelector(
      supabaseAdmin,
      chatId,
      telegramUserId,
      `Currently active: ${business.name}\n\nSelect a business to switch context (your history & deals stay separate per business):`
    );
    return true;
  }

  if (cmd === "/currentbusiness") {
    await sendTelegramMessage(
      chatId,
      `🏢 Active Business Context: ${business.name} (${business.industry})\nMode: ${
        conversation.agent_mode === "human" ? "Human Support" : "AI Assistant"
      }\n\nUse /businesses to switch to another business.`
    );
    return true;
  }

  if (cmd === "/help") {
    const helpMsg = [
      `🤖 ${business.name} — Available Commands`,
      "",
      "/start - Start LeadPulse AI assistant",
      "/businesses - View & switch connected businesses",
      "/currentbusiness - Show active business context",
      "/mydeals - View your business deals",
      "/payments - View your payment history",
      "/balance - View outstanding balances",
      "/pay - Make a payment & submit proof",
      "/status - Check payment verification status",
      "/receipt - View verified payment summary",
      "/support - Request help from the business",
      "/notifications - Manage payment reminders",
      "/cancel - Cancel current operation",
    ].join("\n");
    await sendTelegramMessageWithButtons(chatId, helpMsg, MAIN_MENU_BUTTONS);
    return true;
  }

  if (cmd === "/start") {
    const welcome = `Hi! Welcome to ${business.name}. I'm your AI assistant.\n\nTell me which service you need (${business.services.join(", ")}), or choose an option below:`;
    await sendTelegramMessageWithButtons(chatId, welcome, MAIN_MENU_BUTTONS);
    return true;
  }

  if (cmd === "/mydeals" || cmd === "cmd:mydeals") {
    if (leads.length === 0) {
      await sendTelegramMessage(
        chatId,
        `You don't have any linked deals with ${business.name} yet. Tell me what service you're looking for to get started!`
      );
      return true;
    }

    const lines = [`📋 Your Deals with ${business.name}:`, ""];
    for (const l of leads) {
      const dealAmt = Number(l.final_deal_value ?? l.quoted_amount ?? l.estimated_value ?? 0);
      lines.push(
        `• ${l.service_interest}\n  Amount: ${formatCurrency(dealAmt, business.currency)} | Status: ${l.status} | Payment: ${(l.payment_status ?? "pending").replace("_", " ")}`
      );
    }
    await sendTelegramMessageWithButtons(chatId, lines.join("\n"), MAIN_MENU_BUTTONS);
    return true;
  }

  if (cmd === "/balance" || cmd === "cmd:balance") {
    if (leads.length === 0) {
      await sendTelegramMessage(chatId, `No linked deals found for your account.`);
      return true;
    }

    const lines = [`💰 Your Balance Summary (${business.name}):`, ""];
    for (const l of leads) {
      const [{ data: payments }, { data: insts }] = await Promise.all([
        supabaseAdmin.from("payments").select("*").eq("lead_id", l.id),
        supabaseAdmin
          .from("payment_installments")
          .select("*")
          .eq("lead_id", l.id)
          .order("installment_number", { ascending: true }),
      ]);
      const fin = calculateDealFinancials(
        l,
        (payments ?? []) as PaymentRecord[],
        (insts ?? []) as PaymentInstallment[]
      );
      const nextInst = ((insts ?? []) as PaymentInstallment[]).find((i) => i.status !== "paid");
      lines.push(
        `• ${l.service_interest}`,
        `  Agreed Deal: ${formatCurrency(fin.finalDealValue, business.currency)}`,
        `  Verified Received: ${formatCurrency(fin.amountCollected, business.currency)}`,
        `  Outstanding: ${formatCurrency(fin.outstandingBalance, business.currency)}`
      );
      if (nextInst) {
        const rem = Math.max(nextInst.amount_due - nextInst.amount_paid, 0);
        lines.push(
          `  Next Installment (#${nextInst.installment_number}): ${formatCurrency(
            rem,
            business.currency
          )} due ${nextInst.due_date}`
        );
      }
      lines.push("");
    }
    await sendTelegramMessageWithButtons(chatId, lines.join("\n"), [
      [{ text: "💸 Pay an Installment", callback_data: "cmd:pay" }],
    ]);
    return true;
  }

  if (cmd === "/payments" || cmd === "cmd:payments") {
    if (leads.length === 0) {
      await sendTelegramMessage(chatId, `No linked deals or payments found.`);
      return true;
    }

    const leadIds = leads.map((l) => l.id);
    const [{ data: payments }, { data: verifs }] = await Promise.all([
      supabaseAdmin
        .from("payments")
        .select("*")
        .in("lead_id", leadIds)
        .order("payment_date", { ascending: false }),
      supabaseAdmin
        .from("payment_verification_requests")
        .select("*")
        .in("lead_id", leadIds)
        .order("created_at", { ascending: false }),
    ]);

    const verified = ((payments ?? []) as PaymentRecord[]).filter(
      (p) => p.status === "paid" || p.status === "partially_paid"
    );
    const pending = ((verifs ?? []) as PaymentVerificationRequest[]).filter(
      (v) => v.status === "pending_verification"
    );
    const rejected = ((verifs ?? []) as PaymentVerificationRequest[]).filter(
      (v) => v.status === "rejected"
    );

    const lines = [`💳 Payment History (${business.name})`, ""];
    lines.push(`✅ Verified Payments (${verified.length}):`);
    if (verified.length === 0) lines.push("  None yet.");
    for (const p of verified.slice(0, 8)) {
      lines.push(
        `  • ${formatCurrency(p.amount, business.currency)} (${p.payment_method}) on ${p.payment_date.slice(0, 10)}${p.transaction_reference ? ` · UTR: ${p.transaction_reference}` : ""}`
      );
    }

    if (pending.length > 0) {
      lines.push("", `⏳ Pending Verification (${pending.length}):`);
      for (const v of pending) {
        lines.push(
          `  • ${v.claimed_amount ? formatCurrency(v.claimed_amount, business.currency) : "Submitted"} · UTR: ${v.transaction_reference || "N/A"}`
        );
      }
    }

    if (rejected.length > 0) {
      lines.push("", `❌ Rejected Submissions (${rejected.length}):`);
      for (const v of rejected.slice(0, 5)) {
        lines.push(
          `  • ${v.claimed_amount ? formatCurrency(v.claimed_amount, business.currency) : "Submission"} — Reason: ${v.rejection_reason || "Not verified"}`
        );
      }
    }

    await sendTelegramMessage(chatId, lines.join("\n"));
    return true;
  }

  if (cmd === "/status" || cmd === "cmd:status") {
    if (leads.length === 0) {
      await sendTelegramMessage(chatId, "No linked deals found for your account.");
      return true;
    }

    const { data: verifs } = await supabaseAdmin
      .from("payment_verification_requests")
      .select("*")
      .in(
        "lead_id",
        leads.map((l) => l.id)
      )
      .order("created_at", { ascending: false })
      .limit(1);

    const latest = (verifs?.[0] as PaymentVerificationRequest | undefined) ?? null;
    if (!latest) {
      await sendTelegramMessage(
        chatId,
        "You have not submitted any payment verification requests yet. Use /pay to submit payment proof."
      );
      return true;
    }

    if (latest.status === "pending_verification") {
      await sendTelegramMessage(
        chatId,
        `⏳ Your payment proof${latest.claimed_amount ? ` (${formatCurrency(latest.claimed_amount, business.currency)})` : ""} is awaiting business verification from ${business.name}.`
      );
    } else if (latest.status === "approved") {
      await sendTelegramMessage(
        chatId,
        `✅ Your payment of ${formatCurrency(latest.claimed_amount ?? 0, business.currency)} has been verified.`
      );
    } else if (latest.status === "rejected") {
      await sendTelegramMessage(
        chatId,
        `❌ Your payment proof could not be verified.\nReason: ${latest.rejection_reason || "Invalid or unmatched details"}\n\nPlease contact ${business.name} or use /pay to submit new proof.`
      );
    } else {
      await sendTelegramMessage(chatId, `Latest submission status: ${latest.status}`);
    }
    return true;
  }

  if (cmd === "/receipt" || cmd === "cmd:receipt") {
    if (leads.length === 0) {
      await sendTelegramMessage(chatId, "No linked deals found.");
      return true;
    }

    const leadIds = leads.map((l) => l.id);
    const { data: payments } = await supabaseAdmin
      .from("payments")
      .select("*")
      .in("lead_id", leadIds)
      .in("status", ["paid", "partially_paid"])
      .order("payment_date", { ascending: false });

    const verified = (payments ?? []) as PaymentRecord[];
    if (verified.length === 0) {
      await sendTelegramMessage(
        chatId,
        "No verified payments recorded yet. Receipts are only generated for owner-verified payments."
      );
      return true;
    }

    const totalVerified = verified.reduce((s, p) => s + Number(p.amount), 0);
    const lines = [
      `🧾 Verified Payment Summary — ${business.name}`,
      `Total Verified Received: ${formatCurrency(totalVerified, business.currency)}`,
      "",
      ...verified.slice(0, 10).map(
        (p) =>
          `• ${p.payment_date.slice(0, 10)} — ${formatCurrency(p.amount, business.currency)} (${p.payment_method})${p.transaction_reference ? ` · Ref: ${p.transaction_reference}` : ""}`
      ),
    ];
    await sendTelegramMessage(chatId, lines.join("\n"));
    return true;
  }

  if (cmd === "/support" || cmd === "cmd:support") {
    await supabaseAdmin
      .from("conversations")
      .update({ agent_mode: "human" })
      .eq("id", conversation.id);

    if (leads[0]) {
      await supabaseAdmin.from("lead_activities").insert({
        business_id: business.id,
        lead_id: leads[0].id,
        activity_type: "support_requested",
        title: "Customer requested human support via /support",
        description: "Conversation switched to Human takeover mode",
      });
    }

    await sendTelegramMessage(
      chatId,
      `🤝 I've connected your chat to ${business.name}'s team. A representative will reply to you here shortly.`
    );
    return true;
  }

  if (cmd === "/notifications" || cmd === "cmd:notifications") {
    if (leads.length === 0) {
      await sendTelegramMessage(chatId, "No linked deals found to configure notifications.");
      return true;
    }
    const currentConsent = leads[0].payment_notifications_consent !== false;
    await sendTelegramMessageWithButtons(
      chatId,
      `🔔 Payment reminder notifications are currently: ${currentConsent ? "ENABLED" : "DISABLED"}`,
      [
        [
          { text: "Enable Reminders", callback_data: "notif:on" },
          { text: "Disable Reminders", callback_data: "notif:off" },
        ],
      ]
    );
    return true;
  }

  if (cmd === "/pay" || cmd === "cmd:pay") {
    if (leads.length === 0) {
      await sendTelegramMessage(
        chatId,
        `You don't have any linked deals with ${business.name} yet. Send a message describing the service you need!`
      );
      return true;
    }

    const unpaidDeals: { lead: Lead; outstanding: number }[] = [];
    for (const l of leads) {
      if (l.status === "Lost") continue;
      const [{ data: payments }, { data: insts }] = await Promise.all([
        supabaseAdmin.from("payments").select("*").eq("lead_id", l.id),
        supabaseAdmin.from("payment_installments").select("*").eq("lead_id", l.id),
      ]);
      const fin = calculateDealFinancials(
        l,
        (payments ?? []) as PaymentRecord[],
        (insts ?? []) as PaymentInstallment[]
      );
      if (fin.outstandingBalance > 0 || fin.finalDealValue > 0) {
        unpaidDeals.push({ lead: l, outstanding: fin.outstandingBalance });
      }
    }

    if (unpaidDeals.length === 0) {
      await sendTelegramMessage(chatId, "All your deals are currently settled! 🎉");
      return true;
    }

    if (unpaidDeals.length === 1) {
      await handleDealSelectionForPay({
        supabaseAdmin,
        business,
        chatId,
        lead: unpaidDeals[0].lead,
      });
      return true;
    }

    await sendTelegramMessageWithButtons(
      chatId,
      "Select a deal to pay:",
      unpaidDeals.map((d) => [
        {
          text: `${d.lead.service_interest} (${formatCurrency(d.outstanding, business.currency)} left)`,
          callback_data: `pdeal:${d.lead.id}`,
        },
      ])
    );
    return true;
  }

  return false;
}

export async function handleDealSelectionForPay(params: {
  supabaseAdmin: SupabaseClient;
  business: Business;
  chatId: string;
  lead: Lead;
}) {
  const { supabaseAdmin, business, chatId, lead } = params;
  const { data: insts } = await supabaseAdmin
    .from("payment_installments")
    .select("*")
    .eq("lead_id", lead.id)
    .neq("status", "paid")
    .order("installment_number", { ascending: true });

  const openInsts = (insts ?? []) as PaymentInstallment[];
  if (openInsts.length === 0) {
    await showInstallmentPaymentDetails({
      supabaseAdmin,
      business,
      chatId,
      lead,
      installment: null,
    });
    return;
  }

  if (openInsts.length === 1) {
    await showInstallmentPaymentDetails({
      supabaseAdmin,
      business,
      chatId,
      lead,
      installment: openInsts[0],
    });
    return;
  }

  await sendTelegramMessageWithButtons(
    chatId,
    `Select an installment for ${lead.service_interest}:`,
    openInsts.map((i) => {
      const rem = Math.max(i.amount_due - i.amount_paid, 0);
      return [
        {
          text: `Installment #${i.installment_number} — ${formatCurrency(rem, business.currency)} (Due ${i.due_date})`,
          callback_data: `pinst:${i.id}`,
        },
      ];
    })
  );
}

export async function handleInstallmentSelectionForPay(params: {
  supabaseAdmin: SupabaseClient;
  business: Business;
  chatId: string;
  telegramUserId: string | null;
  installmentId: string;
}) {
  const { supabaseAdmin, business, chatId, telegramUserId, installmentId } = params;
  const { data: inst } = await supabaseAdmin
    .from("payment_installments")
    .select("*")
    .eq("id", installmentId)
    .eq("business_id", business.id)
    .maybeSingle();

  if (!inst) {
    await sendTelegramMessage(chatId, "Installment not found.");
    return;
  }

  const lead = await verifyCustomerOwnsLead(
    supabaseAdmin,
    business.id,
    chatId,
    telegramUserId,
    inst.lead_id
  );
  if (!lead) {
    await sendTelegramMessage(chatId, "Access denied: this installment is not linked to your account.");
    return;
  }

  await showInstallmentPaymentDetails({
    supabaseAdmin,
    business,
    chatId,
    lead,
    installment: inst as PaymentInstallment,
  });
}

export async function handleProofSubmissionStep(params: {
  supabaseAdmin: SupabaseClient;
  business: Business;
  conversation: Conversation;
  chatId: string;
  telegramUserId: string | null;
  incomingText: string;
  photoFileId: string | null;
  documentMeta?: {
    file_id: string;
    file_name?: string;
    mime_type?: string;
    file_size?: number;
  } | null;
  messageId: string;
  updateId: number;
}): Promise<boolean> {
  const {
    supabaseAdmin,
    business,
    conversation,
    chatId,
    telegramUserId,
    incomingText,
    photoFileId,
    documentMeta,
    messageId,
    updateId,
  } = params;

  const proofState = conversation.intake_state?.awaiting_payment_proof;
  if (!proofState?.lead_id) return false;

  // Verify customer owns the lead in proofState
  const lead = await verifyCustomerOwnsLead(
    supabaseAdmin,
    business.id,
    chatId,
    telegramUserId,
    proofState.lead_id
  );
  if (!lead) {
    const next = { ...(conversation.intake_state ?? {}) };
    delete next.awaiting_payment_proof;
    await supabaseAdmin.from("conversations").update({ intake_state: next }).eq("id", conversation.id);
    await sendTelegramMessage(chatId, "Session expired or unauthorized lead.");
    return true;
  }

  const step = proofState.step ?? "amount";

  // Step 1: Amount
  if (step === "amount") {
    const cleaned = incomingText.replace(/[₹,\s]/g, "");
    const amt = Number(cleaned);
    if (!Number.isFinite(amt) || amt <= 0) {
      await sendTelegramMessage(
        chatId,
        "Please enter a valid numeric payment amount (e.g. 5000), or send /cancel to abort."
      );
      return true;
    }

    await supabaseAdmin
      .from("conversations")
      .update({
        intake_state: {
          ...(conversation.intake_state ?? {}),
          awaiting_payment_proof: { ...proofState, step: "method", claimed_amount: amt },
        },
      })
      .eq("id", conversation.id);

    await sendTelegramMessageWithButtons(chatId, "Select the payment method you used:", [
      [
        { text: "UPI", callback_data: "pm:UPI" },
        { text: "Bank transfer", callback_data: "pm:Bank transfer" },
      ],
      [
        { text: "Cash", callback_data: "pm:Cash" },
        { text: "Card", callback_data: "pm:Card" },
        { text: "Other", callback_data: "pm:Other" },
      ],
    ]);
    return true;
  }

  // Step 2: Payment Method (if typed as text instead of button)
  if (step === "method") {
    const validMethods: PaymentMethod[] = ["UPI", "Bank transfer", "Cash", "Card", "Other"];
    const matched =
      validMethods.find((m) => m.toLowerCase() === incomingText.trim().toLowerCase()) ?? "Other";
    const nextStep = matched === "UPI" ? "screenshot" : "utr";

    await supabaseAdmin
      .from("conversations")
      .update({
        intake_state: {
          ...(conversation.intake_state ?? {}),
          awaiting_payment_proof: { ...proofState, step: nextStep, payment_method: matched },
        },
      })
      .eq("id", conversation.id);

    await sendTelegramMessage(
      chatId,
      matched === "UPI"
        ? "Please upload your UPI payment screenshot (JPEG, PNG, or WebP, max 8 MB). You can optionally add your UTR in the caption."
        : "Please enter your UTR / Transaction Reference number:"
    );
    return true;
  }

  // Step 3: UTR / Reference
  if (step === "utr") {
    const utr = incomingText.trim();
    if (!utr || utr.length < 3) {
      await sendTelegramMessage(
        chatId,
        "Please enter a valid UTR / Transaction Reference number (at least 3 characters):"
      );
      return true;
    }

    await supabaseAdmin
      .from("conversations")
      .update({
        intake_state: {
          ...(conversation.intake_state ?? {}),
          awaiting_payment_proof: {
            ...proofState,
            step: "screenshot",
            transaction_reference: utr,
          },
        },
      })
      .eq("id", conversation.id);

    await sendTelegramMessage(
      chatId,
      "Now please upload your payment screenshot (as a Telegram photo or JPEG/PNG/WebP image document, max 8 MB)."
    );
    return true;
  }

  // Step 4: Screenshot upload
  const fileId = photoFileId || documentMeta?.file_id || null;
  if (!fileId) {
    await sendTelegramMessage(
      chatId,
      "Please attach your payment screenshot (JPEG, PNG, or WebP image, max 8 MB), or send /cancel to abort."
    );
    return true;
  }

  const requestId = randomUUID();
  const ingest = await ingestTelegramPaymentScreenshot({
    supabaseAdmin,
    businessId: business.id,
    leadId: lead.id,
    verificationRequestId: requestId,
    telegramFileId: fileId,
    declaredMimeType: documentMeta?.mime_type,
    declaredFilename: documentMeta?.file_name,
    declaredFileSize: documentMeta?.file_size,
  });

  if (!ingest.ok || !ingest.storagePath) {
    await sendTelegramMessage(
      chatId,
      `❌ Could not accept file: ${ingest.error}\nPlease upload a valid JPEG, PNG, or WebP screenshot under 8 MB.`
    );
    return true;
  }

  const claimedAmt = proofState.claimed_amount ?? null;
  const payMethod = proofState.payment_method ?? "UPI";
  const utr = proofState.transaction_reference ?? (incomingText.trim() || null);

  await supabaseAdmin.from("payment_verification_requests").insert({
    id: requestId,
    business_id: business.id,
    lead_id: lead.id,
    installment_id: proofState.installment_id ?? null,
    conversation_id: conversation.id,
    telegram_chat_id: chatId,
    telegram_user_id: telegramUserId,
    claimed_amount: claimedAmt,
    payment_method: payMethod,
    transaction_reference: utr,
    screenshot_file_id: fileId,
    screenshot_storage_path: ingest.storagePath,
    status: "pending_verification",
  });

  await supabaseAdmin.from("payment_verification_evidence").insert({
    verification_request_id: requestId,
    business_id: business.id,
    storage_bucket: "payment-evidence",
    storage_path: ingest.storagePath,
    original_filename: ingest.originalFilename || "screenshot.jpg",
    mime_type: ingest.mimeType || "image/jpeg",
    file_size: ingest.fileSize || 1,
    telegram_file_id: fileId,
  });

  await supabaseAdmin.from("payment_audit_logs").insert([
    {
      business_id: business.id,
      lead_id: lead.id,
      verification_request_id: requestId,
      event_type: "submission_created",
      actor_type: "customer",
      actor_id: telegramUserId ?? chatId,
      details: { claimed_amount: claimedAmt, payment_method: payMethod, utr },
    },
    {
      business_id: business.id,
      lead_id: lead.id,
      verification_request_id: requestId,
      event_type: "evidence_uploaded",
      actor_type: "customer",
      actor_id: telegramUserId ?? chatId,
      details: {
        storage_path: ingest.storagePath,
        mime_type: ingest.mimeType,
        file_size: ingest.fileSize,
      },
    },
  ]);

  await supabaseAdmin.from("lead_activities").insert({
    business_id: business.id,
    lead_id: lead.id,
    activity_type: "payment_proof_submitted",
    title: "Customer submitted payment proof for verification",
    description: `Amount: ${claimedAmt ? formatCurrency(claimedAmt, business.currency) : "N/A"} · ${payMethod} · UTR: ${utr || "N/A"}`,
  });

  // Clear awaiting state and record message
  const nextState = { ...(conversation.intake_state ?? {}) };
  delete nextState.awaiting_payment_proof;
  await supabaseAdmin
    .from("conversations")
    .update({
      intake_state: nextState,
      last_message_at: new Date().toISOString(),
      unread_count: (conversation.unread_count ?? 0) + 1,
    })
    .eq("id", conversation.id);

  await supabaseAdmin.from("conversation_messages").insert({
    business_id: business.id,
    conversation_id: conversation.id,
    direction: "inbound",
    sender_type: "customer",
    content: `[Payment Screenshot Uploaded · ${payMethod} · UTR: ${utr || "N/A"}]`,
    external_message_id: messageId,
    external_update_id: updateId,
    delivery_status: "received",
  });

  let instNumberText = "Deal Balance";
  if (proofState.installment_id) {
    const { data: inst } = await supabaseAdmin
      .from("payment_installments")
      .select("installment_number")
      .eq("id", proofState.installment_id)
      .maybeSingle();
    if (inst?.installment_number) {
      instNumberText = `#${inst.installment_number}`;
    }
  }

  const ackMsg = [
    "✅ Payment proof received!",
    "",
    `Amount submitted: ${claimedAmt ? formatCurrency(claimedAmt, business.currency) : "Pending review"}`,
    `Installment: ${instNumberText}`,
    "",
    `Your payment is now awaiting verification from ${business.name}.`,
    "",
    "We will notify you as soon as the business owner reviews it.",
    "",
    "Thank you!",
  ].join("\n");

  await sendTelegramMessage(chatId, ackMsg);
  await supabaseAdmin.from("conversation_messages").insert({
    business_id: business.id,
    conversation_id: conversation.id,
    direction: "outbound",
    sender_type: "ai",
    content: ackMsg,
    delivery_status: "sent",
    metadata: { type: "payment_proof_ack", verification_request_id: requestId },
  });

  return true;
}
