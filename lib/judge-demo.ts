import { deflateSync } from "node:zlib";
import type { SupabaseClient } from "@supabase/supabase-js";
import { calculateLeadScore } from "@/lib/ai/scoring";
import type { Business, LeadSource, LeadStatus, UrgencyLevel } from "@/types/database";

export const JUDGE_DEMO_EMAIL = "whiteghostinj@gmail.com";
export const JUDGE_DEMO_BUSINESS_NAME = "Ac wala";
export const JUDGE_DEMO_ENTRY_TOKEN = "demo";

export const AC_WALA_PROFILE = {
  name: JUDGE_DEMO_BUSINESS_NAME,
  industry: "AC Repair & HVAC Installation",
  services: [
    "Split AC Installation",
    "AC Gas Refill",
    "Emergency AC Repair",
    "Annual Maintenance (AMC)",
  ],
  target_customers: "Homeowners, apartments, clinics, and local offices",
  location: "Bengaluru",
  preferred_language: "English, Hindi & Hinglish",
  preferred_tone: "Professional & Friendly",
  typical_min_value: 1000,
  typical_max_value: 50000,
  currency: "INR",
  entry_token: JUDGE_DEMO_ENTRY_TOKEN,
  is_demo: true,
  is_system_managed: true,
  is_active: true,
};

function isoDaysOffset(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function dateDaysOffset(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// Generate a valid minimal PNG image (240x80 teal/navy banner) without external image libs
function buildSampleReceiptPng(): Buffer {
  const width = 240;
  const height = 80;
  const raw = Buffer.alloc((width * 4 + 1) * height);

  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter type 0
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 4;
      const isBorder = x < 4 || x >= width - 4 || y < 4 || y >= height - 4;
      const isStripe = (x + y) % 24 < 6;
      if (isBorder) {
        raw[px] = 20;
        raw[px + 1] = 184;
        raw[px + 2] = 166;
        raw[px + 3] = 255;
      } else if (isStripe) {
        raw[px] = 241;
        raw[px + 1] = 245;
        raw[px + 2] = 249;
        raw[px + 3] = 255;
      } else {
        raw[px] = 255;
        raw[px + 1] = 255;
        raw[px + 2] = 255;
        raw[px + 3] = 255;
      }
    }
  }

  function crc32(buf: Buffer): number {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c ^= buf[i];
      for (let k = 0; k < 8; k++) {
        c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
      }
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function chunk(type: string, data: Buffer): Buffer {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, "ascii");
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

export async function ensureJudgeAuthUser(admin: SupabaseClient): Promise<{
  userId: string;
  email: string;
  created: boolean;
  setupNote: string;
}> {
  const { data: listed, error: listErr } = await admin.auth.admin.listUsers({
    perPage: 1000,
  });
  if (listErr) {
    throw new Error(`Failed listing Supabase Auth users: ${listErr.message}`);
  }

  const existing = (listed?.users ?? []).find(
    (u) => (u.email ?? "").toLowerCase() === JUDGE_DEMO_EMAIL
  );
  if (existing) {
    return {
      userId: existing.id,
      email: existing.email ?? JUDGE_DEMO_EMAIL,
      created: false,
      setupNote: "Existing Supabase Auth account reused (password and verification preserved).",
    };
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://leadpulse-ai-iota.vercel.app").trim();
  const { data: invited, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(
    JUDGE_DEMO_EMAIL,
    {
      redirectTo: `${appUrl}/auth/callback?next=/reset-password`,
    }
  );

  if (inviteErr || !invited.user) {
    throw new Error(
      `Failed inviting judge demo user (${JUDGE_DEMO_EMAIL}): ${inviteErr?.message ?? "unknown error"}`
    );
  }

  return {
    userId: invited.user.id,
    email: invited.user.email ?? JUDGE_DEMO_EMAIL,
    created: true,
    setupNote:
      "Provisioned via Supabase Auth Admin invitation; owner can set their LeadPulse password from the email link or Forgot Password.",
  };
}

export async function ensureAcWalaJudgeBusiness(
  admin: SupabaseClient,
  ownerId: string
): Promise<{ business: Business; created: boolean }> {
  const { data: existingRows } = await admin
    .from("businesses")
    .select("*")
    .or(`owner_id.eq.${ownerId},entry_token.eq.${JUDGE_DEMO_ENTRY_TOKEN}`)
    .order("created_at", { ascending: true });

  const existing = ((existingRows ?? []) as Business[]).find(
    (b) => b.owner_id === ownerId || (b.is_system_managed && b.entry_token === JUDGE_DEMO_ENTRY_TOKEN)
  );

  if (existing) {
    const { data: updated, error: upErr } = await admin
      .from("businesses")
      .update({
        owner_id: ownerId,
        name: AC_WALA_PROFILE.name,
        industry: AC_WALA_PROFILE.industry,
        services: AC_WALA_PROFILE.services,
        target_customers: AC_WALA_PROFILE.target_customers,
        location: AC_WALA_PROFILE.location,
        preferred_language: AC_WALA_PROFILE.preferred_language,
        preferred_tone: AC_WALA_PROFILE.preferred_tone,
        typical_min_value: AC_WALA_PROFILE.typical_min_value,
        typical_max_value: AC_WALA_PROFILE.typical_max_value,
        currency: AC_WALA_PROFILE.currency,
        entry_token: JUDGE_DEMO_ENTRY_TOKEN,
        is_demo: true,
        is_system_managed: true,
        is_active: true,
      })
      .eq("id", existing.id)
      .select("*")
      .single();

    if (upErr || !updated) {
      throw new Error(`Failed updating Ac wala workspace: ${upErr?.message ?? "unknown"}`);
    }
    return { business: updated as Business, created: false };
  }

  const { data: created, error: createErr } = await admin
    .from("businesses")
    .insert({
      owner_id: ownerId,
      ...AC_WALA_PROFILE,
    })
    .select("*")
    .single();

  if (createErr || !created) {
    throw new Error(`Failed creating Ac wala workspace: ${createErr?.message ?? "unknown"}`);
  }

  // Safe default payment settings (no real bank/UPI exposed, reminders disabled for synthetic data)
  await admin.from("business_payment_settings").upsert(
    {
      business_id: created.id,
      upi_enabled: false,
      bank_enabled: false,
      auto_reminders_enabled: false,
      send_final_thank_you: false,
      reminder_time_local: "10:00",
      reminder_timezone: "Asia/Kolkata",
      include_qr_in_reminders: false,
      include_bank_in_reminders: false,
      overdue_reminders_enabled: false,
    },
    { onConflict: "business_id" }
  );

  return { business: created as Business, created: true };
}

interface JudgeLeadTemplate {
  seedId: string;
  full_name: string;
  phone: string | null;
  telegram_username: string | null;
  source: LeadSource;
  service_interest: string;
  notes: string;
  location: string;
  urgency: UrgencyLevel;
  timeline: string;
  stated_budget: string;
  estimated_value: number;
  quoted_amount?: number;
  final_deal_value?: number | null;
  discount_amount?: number;
  discount_reason?: string | null;
  payment_status?: string;
  status: LeadStatus;
  daysOffsetFollowUp: number | null;
  daysAgoCreated: number;
  ai_summary: string;
  recommended_action: string;
  purchaseSignal: number;
  engagementSignal: number;
}

const JUDGE_LEAD_TEMPLATES: JudgeLeadTemplate[] = [
  {
    seedId: "judge_lead_rahul",
    full_name: "Rahul (Sample)",
    phone: "+91 98450 10001",
    telegram_username: "rahul_sample",
    source: "telegram",
    service_interest: "Split AC Installation",
    notes: "[Synthetic Demo] Needs 2x Split AC installed in Koramangala apartment this week.",
    location: "Koramangala, Bengaluru",
    urgency: "immediate",
    timeline: "Within 48 hours",
    stated_budget: "₹35,000",
    estimated_value: 35000,
    quoted_amount: 35000,
    status: "Qualified",
    daysOffsetFollowUp: -2,
    daysAgoCreated: 4,
    ai_summary: "Synthetic high-intent enquiry for two Split AC installations in Koramangala.",
    recommended_action: "Call Rahul to confirm installation slot and copper piping quote.",
    purchaseSignal: 28,
    engagementSignal: 18,
  },
  {
    seedId: "judge_lead_whiteghost",
    full_name: "Whiteghost (Sample)",
    phone: "+91 98450 10002",
    telegram_username: "whiteghost_sample",
    source: "telegram",
    service_interest: "Split AC Installation",
    notes: "[Synthetic Demo] Agreed deal ₹24,000 (₹2,000 discount). Paid ₹5,000 Cash + ₹5,000 UPI.",
    location: "Vasanth Nagar, Bengaluru",
    urgency: "immediate",
    timeline: "Booked",
    stated_budget: "₹24,000",
    estimated_value: 26000,
    quoted_amount: 26000,
    final_deal_value: 24000,
    discount_amount: 2000,
    discount_reason: "Repeat customer bundle discount",
    payment_status: "partially_paid",
    status: "Converted",
    daysOffsetFollowUp: 3,
    daysAgoCreated: 8,
    ai_summary: "Synthetic converted deal for Split AC Installation; partially paid (₹10,000 of ₹24,000).",
    recommended_action: "Review pending sample payment verification and track remaining ₹14,000.",
    purchaseSignal: 29,
    engagementSignal: 19,
  },
  {
    seedId: "judge_lead_amit",
    full_name: "Amit (Sample)",
    phone: "+91 98450 10003",
    telegram_username: "amit_sample",
    source: "telegram",
    service_interest: "AC Gas Refill",
    notes: "[Synthetic Demo] Cooling dropped in bedroom split AC, asking for gas refill quote.",
    location: "Indiranagar, Bengaluru",
    urgency: "this_week",
    timeline: "This weekend",
    stated_budget: "₹2,500",
    estimated_value: 2500,
    quoted_amount: 2500,
    status: "Contacted",
    daysOffsetFollowUp: 0,
    daysAgoCreated: 3,
    ai_summary: "Synthetic warm enquiry for AC gas refill and leak check in Indiranagar.",
    recommended_action: "Follow up today to confirm technician visit.",
    purchaseSignal: 18,
    engagementSignal: 13,
  },
  {
    seedId: "judge_lead_priya",
    full_name: "Priya (Sample)",
    phone: "+91 98450 10004",
    telegram_username: "priya_sample",
    source: "telegram",
    service_interest: "Emergency AC Repair",
    notes: "[Synthetic Demo] Water leaking from indoor unit, urgent repair requested.",
    location: "HSR Layout, Bengaluru",
    urgency: "immediate",
    timeline: "Today",
    stated_budget: "₹5,000",
    estimated_value: 5000,
    quoted_amount: 5000,
    status: "New",
    daysOffsetFollowUp: -1,
    daysAgoCreated: 2,
    ai_summary: "Synthetic urgent repair enquiry for indoor unit water leakage.",
    recommended_action: "Assign emergency technician immediately.",
    purchaseSignal: 26,
    engagementSignal: 16,
  },
  {
    seedId: "judge_lead_karan",
    full_name: "Karan (Sample)",
    phone: "+91 98450 10005",
    telegram_username: null,
    source: "manual",
    service_interest: "Annual Maintenance (AMC)",
    notes: "[Synthetic Demo] Comparing AMC plans for next quarter.",
    location: "Whitefield, Bengaluru",
    urgency: "exploring",
    timeline: "Next month",
    stated_budget: "₹8,000",
    estimated_value: 8000,
    status: "New",
    daysOffsetFollowUp: 6,
    daysAgoCreated: 5,
    ai_summary: "Synthetic early-stage AMC price comparison enquiry.",
    recommended_action: "Share annual maintenance brochure and check back next week.",
    purchaseSignal: 9,
    engagementSignal: 8,
  },
  {
    seedId: "judge_lead_neha",
    full_name: "Neha (Sample)",
    phone: "+91 98450 10006",
    telegram_username: "neha_sample",
    source: "telegram",
    service_interest: "Split AC Installation",
    notes: "[Synthetic Demo] New 3BHK flat installation for 2 units.",
    location: "Jayanagar, Bengaluru",
    urgency: "immediate",
    timeline: "Within 3 days",
    stated_budget: "₹30,000",
    estimated_value: 30000,
    quoted_amount: 30000,
    status: "Qualified",
    daysOffsetFollowUp: 2,
    daysAgoCreated: 2,
    ai_summary: "Synthetic qualified installation lead for 2 split units in Jayanagar.",
    recommended_action: "Send formal quotation and confirm wall-mount inspection.",
    purchaseSignal: 27,
    engagementSignal: 17,
  },
  {
    seedId: "judge_lead_arjun",
    full_name: "Arjun (Sample)",
    phone: "+91 98450 10007",
    telegram_username: "arjun_sample",
    source: "telegram",
    service_interest: "Emergency AC Repair",
    notes: "[Synthetic Demo] Clinic waiting room AC compressor tripping.",
    location: "Malleshwaram, Bengaluru",
    urgency: "immediate",
    timeline: "Immediate",
    stated_budget: "₹7,500",
    estimated_value: 7500,
    quoted_amount: 7500,
    status: "Contacted",
    daysOffsetFollowUp: -1,
    daysAgoCreated: 3,
    ai_summary: "Synthetic urgent commercial clinic AC repair enquiry.",
    recommended_action: "Call Arjun with technician ETA.",
    purchaseSignal: 26,
    engagementSignal: 17,
  },
  {
    seedId: "judge_lead_sneha",
    full_name: "Sneha (Sample)",
    phone: "+91 98450 10008",
    telegram_username: null,
    source: "website",
    service_interest: "Annual Maintenance (AMC)",
    notes: "[Synthetic Demo] Wants semi-annual servicing for 3 home ACs.",
    location: "BTM Layout, Bengaluru",
    urgency: "this_week",
    timeline: "This week",
    stated_budget: "₹6,000",
    estimated_value: 6000,
    status: "Contacted",
    daysOffsetFollowUp: 3,
    daysAgoCreated: 4,
    ai_summary: "Synthetic warm residential AMC enquiry for 3 units.",
    recommended_action: "Confirm AMC package inclusions.",
    purchaseSignal: 19,
    engagementSignal: 14,
  },
  {
    seedId: "judge_lead_vikram",
    full_name: "Vikram (Sample)",
    phone: "+91 98450 10009",
    telegram_username: "vikram_sample",
    source: "manual",
    service_interest: "Split AC Installation",
    notes: "[Synthetic Demo] Office floor installation completed and fully paid.",
    location: "MG Road, Bengaluru",
    urgency: "immediate",
    timeline: "Completed",
    stated_budget: "₹42,000",
    estimated_value: 42000,
    quoted_amount: 42000,
    final_deal_value: 42000,
    discount_amount: 0,
    payment_status: "paid",
    status: "Converted",
    daysOffsetFollowUp: null,
    daysAgoCreated: 12,
    ai_summary: "Synthetic fully paid office AC installation deal.",
    recommended_action: "Schedule 6-month preventive checkup reminder.",
    purchaseSignal: 30,
    engagementSignal: 19,
  },
  {
    seedId: "judge_lead_rohan",
    full_name: "Rohan (Sample)",
    phone: "+91 98450 10010",
    telegram_username: "rohan_sample",
    source: "telegram",
    service_interest: "Split AC Installation",
    notes: "[Synthetic Demo] Converted deal with an overdue second installment.",
    location: "JP Nagar, Bengaluru",
    urgency: "this_week",
    timeline: "Booked",
    stated_budget: "₹28,000",
    estimated_value: 28000,
    quoted_amount: 28000,
    final_deal_value: 28000,
    discount_amount: 0,
    payment_status: "overdue",
    status: "Converted",
    daysOffsetFollowUp: -3,
    daysAgoCreated: 10,
    ai_summary: "Synthetic converted deal with ₹18,000 overdue installment balance.",
    recommended_action: "Follow up on overdue installment #2 (₹18,000).",
    purchaseSignal: 27,
    engagementSignal: 17,
  },
  {
    seedId: "judge_lead_meera",
    full_name: "Meera (Sample)",
    phone: "+91 98450 10011",
    telegram_username: null,
    source: "csv",
    service_interest: "AC Gas Refill",
    notes: "[Synthetic Demo] Discounted deal: quoted ₹4,000, agreed ₹3,200, fully paid.",
    location: "Yelahanka, Bengaluru",
    urgency: "this_week",
    timeline: "Completed",
    stated_budget: "₹3,200",
    estimated_value: 4000,
    quoted_amount: 4000,
    final_deal_value: 3200,
    discount_amount: 800,
    discount_reason: "Senior citizen / loyalty discount",
    payment_status: "paid",
    status: "Converted",
    daysOffsetFollowUp: null,
    daysAgoCreated: 9,
    ai_summary: "Synthetic discounted deal fully collected via UPI.",
    recommended_action: "Completed — no action required.",
    purchaseSignal: 24,
    engagementSignal: 15,
  },
  {
    seedId: "judge_lead_ananya",
    full_name: "Ananya (Sample)",
    phone: "+91 98450 10012",
    telegram_username: "ananya_sample",
    source: "telegram",
    service_interest: "Annual Maintenance (AMC)",
    notes: "[Synthetic Demo] Clinic AMC quotation sent and follow-up completed.",
    location: "Sadashivanagar, Bengaluru",
    urgency: "this_month",
    timeline: "This month",
    stated_budget: "₹12,000",
    estimated_value: 12000,
    status: "Qualified",
    daysOffsetFollowUp: 4,
    daysAgoCreated: 6,
    ai_summary: "Synthetic qualified AMC enquiry with completed initial follow-up.",
    recommended_action: "Await clinic management approval.",
    purchaseSignal: 20,
    engagementSignal: 15,
  },
  {
    seedId: "judge_lead_suresh",
    full_name: "Suresh (Sample)",
    phone: "+91 98450 10013",
    telegram_username: null,
    source: "manual",
    service_interest: "Emergency AC Repair",
    notes: "[Synthetic Demo] Chose local vendor due to distance.",
    location: "Electronic City, Bengaluru",
    urgency: "exploring",
    timeline: "Closed",
    stated_budget: "₹4,500",
    estimated_value: 4500,
    status: "Lost",
    daysOffsetFollowUp: null,
    daysAgoCreated: 14,
    ai_summary: "Synthetic lost enquiry.",
    recommended_action: "No further follow-up needed.",
    purchaseSignal: 8,
    engagementSignal: 6,
  },
  {
    seedId: "judge_lead_deepak",
    full_name: "Deepak (Sample)",
    phone: "+91 98450 10014",
    telegram_username: "deepak_sample",
    source: "telegram",
    service_interest: "Split AC Installation",
    notes: "[Synthetic Demo] Asking about installation charges for 1.5T inverter AC.",
    location: "Hebbal, Bengaluru",
    urgency: "this_month",
    timeline: "In 2 weeks",
    stated_budget: "₹22,000",
    estimated_value: 22000,
    status: "New",
    daysOffsetFollowUp: 5,
    daysAgoCreated: 1,
    ai_summary: "Synthetic warm installation enquiry for Hebbal residence.",
    recommended_action: "Share standard installation checklist.",
    purchaseSignal: 18,
    engagementSignal: 13,
  },
];

export async function seedAcWalaJudgeDataset(
  admin: SupabaseClient,
  businessId: string,
  ownerId: string
): Promise<{
  skipped: boolean;
  leadsSeeded: number;
  conversationsSeeded: number;
  paymentsSeeded: number;
}> {
  const { count: existingCount } = await admin
    .from("leads")
    .select("id", { count: "exact", head: true })
    .eq("business_id", businessId)
    .not("demo_seed_id", "is", null);

  if ((existingCount ?? 0) > 0) {
    return { skipped: true, leadsSeeded: 0, conversationsSeeded: 0, paymentsSeeded: 0 };
  }

  const insertedLeadBySeed: Record<string, { id: string; full_name: string }> = {};

  for (const tpl of JUDGE_LEAD_TEMPLATES) {
    const scoreRes = calculateLeadScore({
      serviceInterest: tpl.service_interest,
      urgency: tpl.urgency,
      statedBudget: tpl.stated_budget,
      estimatedValue: tpl.estimated_value,
      typicalMinValue: AC_WALA_PROFILE.typical_min_value,
      typicalMaxValue: AC_WALA_PROFILE.typical_max_value,
      fullName: tpl.full_name,
      phone: tpl.phone,
      telegramUsername: tpl.telegram_username,
      location: tpl.location,
      notes: tpl.notes,
      aiPurchaseIntentSignal: tpl.purchaseSignal,
      aiEngagementSignal: tpl.engagementSignal,
    });

    const { data: leadRow, error: leadErr } = await admin
      .from("leads")
      .insert({
        business_id: businessId,
        demo_seed_id: tpl.seedId,
        full_name: tpl.full_name,
        phone: tpl.phone,
        telegram_username: tpl.telegram_username,
        source: tpl.source,
        service_interest: tpl.service_interest,
        notes: tpl.notes,
        location: tpl.location,
        urgency: tpl.urgency,
        timeline: tpl.timeline,
        stated_budget: tpl.stated_budget,
        estimated_value: tpl.estimated_value,
        initial_estimated_value: tpl.estimated_value,
        quoted_amount: tpl.quoted_amount ?? tpl.estimated_value,
        final_deal_value: tpl.final_deal_value ?? null,
        discount_amount: tpl.discount_amount ?? 0,
        discount_reason: tpl.discount_reason ?? null,
        payment_status: tpl.payment_status ?? "pending",
        status: tpl.status,
        lead_score: scoreRes.lead_score,
        score_band: scoreRes.score_band,
        score_breakdown: scoreRes.score_breakdown,
        ai_summary: tpl.ai_summary,
        recommended_action: tpl.recommended_action,
        next_follow_up_at:
          tpl.daysOffsetFollowUp === null ? null : isoDaysOffset(tpl.daysOffsetFollowUp),
        last_contacted_at: isoDaysOffset(-1),
        is_demo: true,
        created_at: isoDaysOffset(-tpl.daysAgoCreated),
      })
      .select("id, full_name")
      .single();

    if (leadErr || !leadRow) {
      throw new Error(`Failed seeding lead ${tpl.seedId}: ${leadErr?.message ?? "unknown"}`);
    }
    insertedLeadBySeed[tpl.seedId] = leadRow;

    await admin.from("lead_activities").insert({
      business_id: businessId,
      lead_id: leadRow.id,
      activity_type: "score_calculated",
      description: `Synthetic demo lead scored ${scoreRes.lead_score}/100 (${scoreRes.score_band})`,
      metadata: { is_demo: true, demo_seed_id: tpl.seedId },
    });
  }

  // Follow-ups (completed, overdue, due today, upcoming)
  const followUpRows = [
    {
      business_id: businessId,
      lead_id: insertedLeadBySeed.judge_lead_ananya.id,
      demo_seed_id: "judge_fu_ananya_done",
      draft_message: "[Sample] Hi Ananya, sharing the AMC proposal for your clinic.",
      channel: "telegram",
      status: "sent",
      scheduled_for: isoDaysOffset(-2),
      sent_at: isoDaysOffset(-2),
    },
    {
      business_id: businessId,
      lead_id: insertedLeadBySeed.judge_lead_rahul.id,
      demo_seed_id: "judge_fu_rahul_overdue",
      draft_message: "[Sample] Hi Rahul, checking if we can confirm your Split AC installation slot.",
      channel: "telegram",
      status: "approved",
      scheduled_for: isoDaysOffset(-2),
    },
    {
      business_id: businessId,
      lead_id: insertedLeadBySeed.judge_lead_amit.id,
      demo_seed_id: "judge_fu_amit_today",
      draft_message: "[Sample] Hi Amit, our technician is available today for your AC gas refill.",
      channel: "telegram",
      status: "draft",
      scheduled_for: isoDaysOffset(0),
    },
    {
      business_id: businessId,
      lead_id: insertedLeadBySeed.judge_lead_neha.id,
      demo_seed_id: "judge_fu_neha_upcoming",
      draft_message: "[Sample] Hi Neha, following up on your 2-unit Split AC installation quote.",
      channel: "telegram",
      status: "approved",
      scheduled_for: isoDaysOffset(2),
    },
  ];
  await admin.from("follow_up_drafts").insert(followUpRows);

  // Synthetic Financial Data: Whiteghost (partial: ₹5k Cash + ₹5k UPI), Vikram (paid ₹42k), Meera (discounted ₹3.2k), Rohan (overdue ₹18k)
  const wgId = insertedLeadBySeed.judge_lead_whiteghost.id;
  const vikramId = insertedLeadBySeed.judge_lead_vikram.id;
  const meeraId = insertedLeadBySeed.judge_lead_meera.id;
  const rohanId = insertedLeadBySeed.judge_lead_rohan.id;

  const { data: wgInst } = await admin
    .from("payment_installments")
    .insert([
      {
        business_id: businessId,
        lead_id: wgId,
        demo_seed_id: "judge_inst_wg_1",
        installment_number: 1,
        due_date: dateDaysOffset(-7),
        amount_due: 5000,
        amount_paid: 5000,
        status: "paid",
        paid_at: isoDaysOffset(-7),
        notes: "[Sample] Advance (Cash)",
      },
      {
        business_id: businessId,
        lead_id: wgId,
        demo_seed_id: "judge_inst_wg_2",
        installment_number: 2,
        due_date: dateDaysOffset(-2),
        amount_due: 5000,
        amount_paid: 5000,
        status: "paid",
        paid_at: isoDaysOffset(-2),
        notes: "[Sample] Installation (UPI)",
      },
      {
        business_id: businessId,
        lead_id: wgId,
        demo_seed_id: "judge_inst_wg_3",
        installment_number: 3,
        due_date: dateDaysOffset(14),
        amount_due: 14000,
        amount_paid: 0,
        status: "pending",
        notes: "[Sample] Completion balance",
      },
      {
        business_id: businessId,
        lead_id: rohanId,
        demo_seed_id: "judge_inst_rohan_1",
        installment_number: 1,
        due_date: dateDaysOffset(-9),
        amount_due: 10000,
        amount_paid: 10000,
        status: "paid",
        paid_at: isoDaysOffset(-9),
        notes: "[Sample] Advance",
      },
      {
        business_id: businessId,
        lead_id: rohanId,
        demo_seed_id: "judge_inst_rohan_2",
        installment_number: 2,
        due_date: dateDaysOffset(-4),
        amount_due: 18000,
        amount_paid: 0,
        status: "overdue",
        notes: "[Sample] Overdue balance",
      },
    ])
    .select("id, demo_seed_id");

  const instMap = Object.fromEntries((wgInst ?? []).map((i) => [i.demo_seed_id, i.id]));

  const paymentRows = [
    {
      business_id: businessId,
      lead_id: wgId,
      installment_id: instMap.judge_inst_wg_1 ?? null,
      demo_seed_id: "judge_pay_wg_cash",
      amount: 5000,
      payment_method: "Cash",
      payment_date: isoDaysOffset(-7),
      transaction_reference: null,
      status: "paid",
      notes: "[Sample Synthetic] 1st installment received in cash (owner recorded).",
      created_by: ownerId,
    },
    {
      business_id: businessId,
      lead_id: wgId,
      installment_id: instMap.judge_inst_wg_2 ?? null,
      demo_seed_id: "judge_pay_wg_upi",
      amount: 5000,
      payment_method: "UPI",
      payment_date: isoDaysOffset(-2),
      transaction_reference: "SAMPLE-UTR-8472910",
      status: "paid",
      notes: "[Sample Synthetic] 2nd installment verified from sample proof.",
      created_by: ownerId,
    },
    {
      business_id: businessId,
      lead_id: vikramId,
      demo_seed_id: "judge_pay_vikram_bank",
      amount: 42000,
      payment_method: "Bank transfer",
      payment_date: isoDaysOffset(-10),
      transaction_reference: "SAMPLE-NEFT-119023",
      status: "paid",
      notes: "[Sample Synthetic] Full settlement for office installation.",
      created_by: ownerId,
    },
    {
      business_id: businessId,
      lead_id: meeraId,
      demo_seed_id: "judge_pay_meera_upi",
      amount: 3200,
      payment_method: "UPI",
      payment_date: isoDaysOffset(-8),
      transaction_reference: "SAMPLE-UPI-445512",
      status: "paid",
      notes: "[Sample Synthetic] Discounted full payment.",
      created_by: ownerId,
    },
    {
      business_id: businessId,
      lead_id: rohanId,
      installment_id: instMap.judge_inst_rohan_1 ?? null,
      demo_seed_id: "judge_pay_rohan_cash",
      amount: 10000,
      payment_method: "Cash",
      payment_date: isoDaysOffset(-9),
      transaction_reference: null,
      status: "paid",
      notes: "[Sample Synthetic] Advance cash payment.",
      created_by: ownerId,
    },
  ];
  await admin.from("payments").insert(paymentRows);

  // Payment verification requests: 1 approved + 1 pending with sample PNG receipt
  const { data: vrRows } = await admin
    .from("payment_verification_requests")
    .insert([
      {
        business_id: businessId,
        lead_id: wgId,
        installment_id: instMap.judge_inst_wg_2 ?? null,
        demo_seed_id: "judge_vr_approved",
        telegram_user_id: "sample_tg_wg",
        claimed_amount: 5000,
        payment_method: "UPI",
        transaction_reference: "SAMPLE-UTR-8472910",
        status: "approved",
        reviewed_by: ownerId,
        reviewed_at: isoDaysOffset(-2),
      },
      {
        business_id: businessId,
        lead_id: wgId,
        installment_id: instMap.judge_inst_wg_3 ?? null,
        demo_seed_id: "judge_vr_pending",
        telegram_user_id: "sample_tg_wg",
        claimed_amount: 5000,
        payment_method: "UPI",
        transaction_reference: "SAMPLE-NOT-REAL-9911",
        status: "pending_verification",
      },
    ])
    .select("id, demo_seed_id");

  const pendingVrId = (vrRows ?? []).find((r) => r.demo_seed_id === "judge_vr_pending")?.id;
  if (pendingVrId) {
    const samplePng = buildSampleReceiptPng();
    const storagePath = `${businessId}/${wgId}/${pendingVrId}/sample-receipt-not-real.png`;
    const { error: upErr } = await admin.storage
      .from("payment-evidence")
      .upload(storagePath, samplePng, { contentType: "image/png", upsert: true });

    if (!upErr) {
      await admin.from("payment_verification_evidence").insert({
        verification_request_id: pendingVrId,
        business_id: businessId,
        storage_bucket: "payment-evidence",
        storage_path: storagePath,
        original_filename: "SAMPLE — NOT A REAL PAYMENT RECEIPT.png",
        mime_type: "image/png",
        file_size: samplePng.length,
        telegram_file_id: "sample_demo_file_id",
      });
    }
  }

  // 5 realistic sample conversations (read-only in Inbox)
  const sampleConversations = [
    {
      seedId: "judge_conv_1",
      external_chat_id: "demo_chat_rahul_install",
      lead_id: insertedLeadBySeed.judge_lead_rahul.id,
      customer_name: "Rahul (Sample)",
      customer_username: "rahul_sample",
      agent_mode: "ai",
      messages: [
        {
          sender_type: "customer",
          direction: "inbound",
          content: "Hi, I need 2 Split ACs installed in my new flat in Koramangala this week.",
        },
        {
          sender_type: "ai",
          direction: "outbound",
          content:
            "Hi Rahul! Welcome to Ac wala. We handle Split AC Installation across Bengaluru. What is your approximate budget and preferred day?",
        },
        {
          sender_type: "customer",
          direction: "inbound",
          content: "Budget is around ₹35,000 including piping. Ideally within 48 hours.",
        },
        {
          sender_type: "ai",
          direction: "outbound",
          content:
            "Thank you! Your Split AC Installation enquiry in Koramangala has been recorded and prioritized for our team.",
        },
      ],
    },
    {
      seedId: "judge_conv_2",
      external_chat_id: "demo_chat_priya_repair",
      lead_id: insertedLeadBySeed.judge_lead_priya.id,
      customer_name: "Priya (Sample)",
      customer_username: "priya_sample",
      agent_mode: "human",
      messages: [
        {
          sender_type: "customer",
          direction: "inbound",
          content: "Emergency! My AC indoor unit is leaking water in HSR Layout.",
        },
        {
          sender_type: "ai",
          direction: "outbound",
          content:
            "I've flagged your Emergency AC Repair request in HSR Layout for immediate attention. An Ac wala team member can assist right away.",
        },
      ],
    },
    {
      seedId: "judge_conv_3",
      external_chat_id: "demo_chat_karan_price",
      lead_id: insertedLeadBySeed.judge_lead_karan.id,
      customer_name: "Karan (Sample)",
      customer_username: "karan_sample",
      agent_mode: "ai",
      messages: [
        {
          sender_type: "customer",
          direction: "inbound",
          content: "What is the price for Annual Maintenance (AMC) for 2 ACs?",
        },
        {
          sender_type: "ai",
          direction: "outbound",
          content:
            "Thanks for reaching out to Ac wala! Our team prepares exact AMC quotes based on unit count and location (Whitefield). Shall I schedule a quick call?",
        },
      ],
    },
    {
      seedId: "judge_conv_4",
      external_chat_id: "demo_chat_amit_followup",
      lead_id: insertedLeadBySeed.judge_lead_amit.id,
      customer_name: "Amit (Sample)",
      customer_username: "amit_sample",
      agent_mode: "ai",
      messages: [
        {
          sender_type: "customer",
          direction: "inbound",
          content: "AC cooling is weak in Indiranagar, probably needs gas refill.",
        },
        {
          sender_type: "owner",
          direction: "outbound",
          content: "Hi Amit, our technician is in Indiranagar today at 4 PM if that works for you.",
        },
      ],
    },
    {
      seedId: "judge_conv_5",
      external_chat_id: "demo_chat_wg_payment",
      lead_id: insertedLeadBySeed.judge_lead_whiteghost.id,
      customer_name: "Whiteghost (Sample)",
      customer_username: "whiteghost_sample",
      agent_mode: "ai",
      messages: [
        {
          sender_type: "automation",
          direction: "outbound",
          content:
            "[Sample Reminder] Agreed Deal: ₹24,000 | Received: ₹10,000 | Remaining Balance: ₹14,000.",
        },
        {
          sender_type: "customer",
          direction: "inbound",
          content: "I have submitted a sample payment screenshot for review.",
        },
      ],
    },
  ];

  for (const conv of sampleConversations) {
    const { data: convRow, error: convErr } = await admin
      .from("conversations")
      .insert({
        business_id: businessId,
        lead_id: conv.lead_id,
        demo_seed_id: conv.seedId,
        channel: "telegram",
        external_chat_id: conv.external_chat_id,
        external_user_id: conv.external_chat_id,
        external_username: conv.customer_username,
        customer_name: conv.customer_name,
        agent_mode: conv.agent_mode,
        status: "open",
        intake_state: { is_demo_sample: true, read_only: true },
        last_message_at: isoDaysOffset(-1),
      })
      .select("id")
      .single();

    if (convErr || !convRow) {
      throw new Error(`Failed seeding conversation ${conv.seedId}: ${convErr?.message ?? "unknown"}`);
    }

    await admin.from("conversation_messages").insert(
      conv.messages.map((m, idx) => ({
        business_id: businessId,
        conversation_id: convRow.id,
        sender_type: m.sender_type,
        direction: m.direction,
        content: m.content,
        delivery_status: "sent",
        metadata: { is_demo_sample: true },
        created_at: isoDaysOffset(-1 + idx * 0.01),
      }))
    );
  }

  return {
    skipped: false,
    leadsSeeded: Object.keys(insertedLeadBySeed).length,
    conversationsSeeded: sampleConversations.length,
    paymentsSeeded: paymentRows.length,
  };
}

export async function restoreJudgeDemoWorkspace(
  admin: SupabaseClient,
  businessId: string,
  ownerId: string
) {
  // Delete ONLY synthetic demo records identified by demo_seed_id or demo_chat_%
  await admin
    .from("payment_verification_requests")
    .delete()
    .eq("business_id", businessId)
    .not("demo_seed_id", "is", null);

  await admin
    .from("payments")
    .delete()
    .eq("business_id", businessId)
    .not("demo_seed_id", "is", null);

  await admin
    .from("payment_installments")
    .delete()
    .eq("business_id", businessId)
    .not("demo_seed_id", "is", null);

  await admin
    .from("follow_up_drafts")
    .delete()
    .eq("business_id", businessId)
    .not("demo_seed_id", "is", null);

  await admin
    .from("conversations")
    .delete()
    .eq("business_id", businessId)
    .or("demo_seed_id.not.is.null,external_chat_id.like.demo_chat_%");

  await admin
    .from("leads")
    .delete()
    .eq("business_id", businessId)
    .not("demo_seed_id", "is", null);

  return seedAcWalaJudgeDataset(admin, businessId, ownerId);
}
