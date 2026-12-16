import { GoogleGenAI } from "@google/genai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { computeRevenueAndPipelineMetrics } from "@/lib/metrics/revenue";
import { getDateInTimezone } from "@/lib/payments/reminders";
import { formatCurrency } from "@/lib/utils";
import type {
  Business,
  FollowUpDraft,
  Lead,
  PaymentInstallment,
  PaymentRecord,
  PaymentVerificationRequest,
} from "@/types/database";

export interface DailyBriefingData {
  newEnquiriesToday: number;
  hotLeadsCount: number;
  dueTodayFollowUps: number;
  overdueFollowUps: number;
  potentialPipelineAtRisk: number;
  pendingVerificationsCount: number;
  pendingVerificationsAmount: number;
  overdueInstallmentsCount: number;
  overdueInstallmentsAmount: number;
  amountCollectedToday: number;
  recommendations: string[];
  messageText: string;
}

async function generateBriefingRecommendations(params: {
  businessName: string;
  currency: string;
  topHotLeadNames: string[];
  overdueLeadNames: string[];
  pendingVerificationNames: string[];
  overdueInstallmentsCount: number;
}): Promise<string[]> {
  const fallback: string[] = [];
  if (params.topHotLeadNames[0]) {
    fallback.push(`Contact ${params.topHotLeadNames[0]} about their high-priority enquiry.`);
  } else {
    fallback.push("Review new enquiries in the Unified Inbox.");
  }
  if (params.overdueLeadNames.length > 0) {
    fallback.push(
      `Follow up with ${params.overdueLeadNames.length} overdue lead(s) (${params.overdueLeadNames[0]}).`
    );
  } else {
    fallback.push("Keep follow-up schedules up to date in Follow-ups.");
  }
  if (params.pendingVerificationNames.length > 0) {
    fallback.push(
      `Verify ${params.pendingVerificationNames[0]}'s pending payment proof.`
    );
  } else if (params.overdueInstallmentsCount > 0) {
    fallback.push("Review overdue installments in Business Analytics.");
  } else {
    fallback.push("Check your Daily Pipeline in the LeadPulse Dashboard.");
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return fallback;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
    const resp = await ai.models.generateContent({
      model,
      contents: `You are an executive assistant for "${params.businessName}".
Based ONLY on these verified facts, return a JSON array of exactly 3 short, actionable priority strings (no invented names or numbers):
- Hot leads: ${params.topHotLeadNames.join(", ") || "None"}
- Overdue leads: ${params.overdueLeadNames.join(", ") || "None"}
- Pending payment verifications: ${params.pendingVerificationNames.join(", ") || "None"}
- Overdue installments count: ${params.overdueInstallmentsCount}

Return ONLY a JSON array of 3 strings.`,
      config: { responseMimeType: "application/json", temperature: 0.2 },
    });
    const raw = resp.text?.trim() ?? "";
    const match = raw.match(/\[[\s\S]*\]/);
    if (match) {
      const arr = JSON.parse(match[0]);
      if (Array.isArray(arr) && arr.length >= 3) {
        return arr.slice(0, 3).map((s) => String(s));
      }
    }
  } catch {
    // Use deterministic fallback
  }
  return fallback;
}

export async function buildDailyBriefingForBusiness(
  supabaseAdmin: SupabaseClient,
  business: Business,
  nowDate: Date = new Date(),
  timezone = "Asia/Kolkata"
): Promise<DailyBriefingData> {
  const todayStr = getDateInTimezone(nowDate, timezone);
  const last24hIso = new Date(nowDate.getTime() - 86400000).toISOString();

  const [leadsRes, followUpsRes, paymentsRes, installmentsRes, verifsRes] =
    await Promise.all([
      supabaseAdmin
        .from("leads")
        .select("*")
        .eq("business_id", business.id)
        .order("lead_score", { ascending: false }),
      supabaseAdmin.from("follow_up_drafts").select("*").eq("business_id", business.id),
      supabaseAdmin.from("payments").select("*").eq("business_id", business.id),
      supabaseAdmin.from("payment_installments").select("*").eq("business_id", business.id),
      supabaseAdmin
        .from("payment_verification_requests")
        .select("*")
        .eq("business_id", business.id)
        .eq("status", "pending_verification"),
    ]);

  const leads = (leadsRes.data ?? []) as Lead[];
  const followUps = (followUpsRes.data ?? []) as FollowUpDraft[];
  const payments = (paymentsRes.error ? [] : paymentsRes.data ?? []) as PaymentRecord[];
  const installments = (
    installmentsRes.error ? [] : installmentsRes.data ?? []
  ) as PaymentInstallment[];
  const pendingVerifs = (
    verifsRes.error ? [] : verifsRes.data ?? []
  ) as PaymentVerificationRequest[];

  const metrics = computeRevenueAndPipelineMetrics(
    leads,
    followUps,
    nowDate.getTime(),
    payments,
    installments
  );

  const newEnquiriesToday = leads.filter(
    (l) => getDateInTimezone(new Date(l.created_at), timezone) === todayStr || l.created_at >= last24hIso
  ).length;

  const amountCollectedToday = payments
    .filter(
      (p) =>
        (p.status === "paid" || p.status === "partially_paid") &&
        getDateInTimezone(new Date(p.payment_date), timezone) === todayStr
    )
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  const pendingVerificationsAmount = pendingVerifs.reduce(
    (sum, v) => sum + (Number(v.claimed_amount) || 0),
    0
  );

  const leadMap = new Map(leads.map((l) => [l.id, l]));
  const topHotLeadNames = leads
    .filter((l) => l.score_band === "Hot" && l.status !== "Converted" && l.status !== "Lost")
    .slice(0, 3)
    .map((l) => l.full_name.replace(" (Demo)", ""));
  const overdueLeadNames = metrics.leakageLeads
    .slice(0, 3)
    .map((l) => l.full_name.replace(" (Demo)", ""));
  const pendingVerificationNames = pendingVerifs
    .slice(0, 3)
    .map((v) => (leadMap.get(v.lead_id)?.full_name || "Customer").replace(" (Demo)", ""));

  const recommendations = await generateBriefingRecommendations({
    businessName: business.name,
    currency: business.currency,
    topHotLeadNames,
    overdueLeadNames,
    pendingVerificationNames,
    overdueInstallmentsCount: metrics.financialOverview.overdueInstallments.length,
  });

  const messageText = [
    `Good morning, ${business.name}!`,
    "",
    "Here is your LeadPulse Business Briefing.",
    "",
    `New Enquiries (24h): ${newEnquiriesToday}`,
    `Hot Leads (75+): ${metrics.hotLeadsCount}`,
    `Follow-ups Due Today: ${metrics.dueTodayFollowUpsCount}`,
    `Overdue Follow-ups: ${metrics.overdueFollowUpsCount}`,
    `Potential Pipeline at Risk: ${formatCurrency(metrics.atRiskPipelineValue, business.currency)}`,
    `Pending Payment Verification: ${pendingVerifs.length} (${formatCurrency(
      pendingVerificationsAmount,
      business.currency
    )})`,
    `Overdue Installments: ${metrics.financialOverview.overdueInstallments.length} (${formatCurrency(
      metrics.financialOverview.overduePaymentAmount,
      business.currency
    )})`,
    `Amount Collected Today: ${formatCurrency(amountCollectedToday, business.currency)}`,
    "",
    "Today's Top Priorities:",
    ...recommendations.map((r, i) => `${i + 1}. ${r}`),
  ].join("\n");

  return {
    newEnquiriesToday,
    hotLeadsCount: metrics.hotLeadsCount,
    dueTodayFollowUps: metrics.dueTodayFollowUpsCount,
    overdueFollowUps: metrics.overdueFollowUpsCount,
    potentialPipelineAtRisk: metrics.atRiskPipelineValue,
    pendingVerificationsCount: pendingVerifs.length,
    pendingVerificationsAmount,
    overdueInstallmentsCount: metrics.financialOverview.overdueInstallments.length,
    overdueInstallmentsAmount: metrics.financialOverview.overduePaymentAmount,
    amountCollectedToday,
    recommendations,
    messageText,
  };
}

export async function sendTelegramInlineUrlMessage(
  chatId: string,
  text: string,
  appBaseUrl: string
): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return { ok: false, error: "TELEGRAM_BOT_TOKEN missing" };

  const base = appBaseUrl.replace(/\/$/, "");
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      reply_markup: {
        inline_keyboard: [
          [
            { text: "📊 View Dashboard", url: `${base}/app/dashboard` },
            { text: "🔥 View Hot Leads", url: `${base}/app/leads` },
          ],
          [{ text: "💳 Review Payments", url: `${base}/app/payments/verification` }],
        ],
      },
    }),
    cache: "no-store",
  });

  const data = (await res.json()) as {
    ok: boolean;
    description?: string;
    result?: { message_id: number };
  };
  if (!res.ok || !data.ok) {
    return { ok: false, error: data.description || "Telegram sendMessage failed" };
  }
  return { ok: true, messageId: String(data.result?.message_id ?? "") };
}

export async function runDailyOwnerBriefings(
  supabaseAdmin: SupabaseClient,
  nowDate: Date = new Date()
): Promise<{ briefingsSent: number; briefingsSkipped: number; briefingsFailed: number }> {
  let briefingsSent = 0;
  let briefingsSkipped = 0;
  let briefingsFailed = 0;

  const { data: links, error } = await supabaseAdmin
    .from("owner_telegram_links")
    .select("*")
    .eq("is_verified", true)
    .eq("daily_briefing_enabled", true);

  if (error || !links) {
    return { briefingsSent, briefingsSkipped, briefingsFailed };
  }

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://leadpulse-ai-iota.vercel.app";

  for (const link of links) {
    if (!link.telegram_chat_id) {
      briefingsSkipped++;
      continue;
    }

    const tz = link.timezone || "Asia/Kolkata";
    const todayStr = getDateInTimezone(nowDate, tz);

    const { data: existingLog } = await supabaseAdmin
      .from("daily_briefing_logs")
      .select("id, status")
      .eq("business_id", link.business_id)
      .eq("briefing_date", todayStr)
      .eq("channel", "telegram")
      .maybeSingle();

    if (existingLog?.status === "sent") {
      briefingsSkipped++;
      continue;
    }

    const { data: business } = await supabaseAdmin
      .from("businesses")
      .select("*")
      .eq("id", link.business_id)
      .single();

    if (!business) {
      briefingsSkipped++;
      continue;
    }

    const briefing = await buildDailyBriefingForBusiness(
      supabaseAdmin,
      business as Business,
      nowDate,
      tz
    );

    const sendRes = await sendTelegramInlineUrlMessage(
      link.telegram_chat_id,
      briefing.messageText,
      appUrl
    );

    await supabaseAdmin.from("daily_briefing_logs").upsert(
      {
        business_id: link.business_id,
        briefing_date: todayStr,
        channel: "telegram",
        status: sendRes.ok ? "sent" : "failed",
        telegram_message_id: sendRes.messageId ?? null,
        summary_text: briefing.messageText,
        sent_at: sendRes.ok ? new Date().toISOString() : null,
        error_message: sendRes.error ?? null,
      },
      { onConflict: "business_id,briefing_date,channel" }
    );

    if (sendRes.ok) briefingsSent++;
    else briefingsFailed++;
  }

  return { briefingsSent, briefingsSkipped, briefingsFailed };
}
