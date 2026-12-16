import type { SupabaseClient } from "@supabase/supabase-js";
import { calculateLeadScore } from "@/lib/ai/scoring";
import type { LeadSource, LeadStatus, UrgencyLevel } from "@/types/database";

export const DEMO_BUSINESS_DEFAULTS = {
  name: "CoolCare AC Services",
  industry: "AC Repair & HVAC Installation",
  services: [
    "Split AC Installation",
    "AC Gas Refill & Leak Check",
    "Emergency AC Repair",
    "Annual Maintenance Contract (AMC)",
    "Jet Pump Deep Servicing",
    "Commercial Cassette AC Service",
  ],
  target_customers: "Homeowners, apartments, clinics, and small offices",
  location: "Bengaluru & Indiranagar",
  preferred_language: "English / Hinglish",
  preferred_tone: "Professional & Friendly",
  typical_min_value: 800,
  typical_max_value: 65000,
  currency: "INR",
  entry_token: "demo",
  is_demo: true,
};

interface SeedLeadTemplate {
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
  status: LeadStatus;
  daysOffsetFollowUp: number; // negative = overdue, 0 = today, positive = upcoming
  daysAgoCreated: number;
  ai_summary: string;
  recommended_action: string;
  aiPurchaseIntentSignal: number;
  aiEngagementSignal: number;
}

const DEMO_LEAD_TEMPLATES: SeedLeadTemplate[] = [
  {
    full_name: "Rohan Sharma (Demo)",
    phone: "+91 98450 11223",
    telegram_username: "rohan_sharma_demo",
    source: "telegram",
    service_interest: "Split AC Installation",
    notes: "Needs 2x 1.5 Ton Inverter Split ACs installed in new 3BHK flat before weekend move-in.",
    location: "Indiranagar, Bengaluru",
    urgency: "immediate",
    timeline: "Within 24-48 hours",
    stated_budget: "₹12,000 installation + copper piping",
    estimated_value: 14500,
    status: "Qualified",
    daysOffsetFollowUp: -2, // Overdue -> Revenue Leakage Radar!
    daysAgoCreated: 4,
    ai_summary: "High-intent homeowner moving in this weekend needing two split AC installations with piping.",
    recommended_action: "Call immediately to confirm technician slot and copper pipe measurement.",
    aiPurchaseIntentSignal: 28,
    aiEngagementSignal: 18,
  },
  {
    full_name: "Priya Nair (Demo)",
    phone: "+91 99001 44556",
    telegram_username: "priya_nair_blr",
    source: "telegram",
    service_interest: "Commercial Cassette AC Service",
    notes: "Dental clinic has 3 cassette ACs not cooling properly; wants AMC quote for all 3 units.",
    location: "Koramangala 4th Block",
    urgency: "immediate",
    timeline: "Today / Tomorrow",
    stated_budget: "₹25,000 - ₹35,000 AMC",
    estimated_value: 32000,
    status: "New",
    daysOffsetFollowUp: -1, // Overdue -> Revenue Leakage Radar!
    daysAgoCreated: 3,
    ai_summary: "Commercial clinic enquiry for 3 cassette ACs + annual maintenance contract.",
    recommended_action: "Send commercial AMC proposal and dispatch senior technician for inspection.",
    aiPurchaseIntentSignal: 27,
    aiEngagementSignal: 17,
  },
  {
    full_name: "Vikram Mehta (Demo)",
    phone: "+91 98111 77889",
    telegram_username: null,
    source: "manual",
    service_interest: "Annual Maintenance Contract (AMC)",
    notes: "Repeat customer from last summer. Renewing AMC for 4 split ACs at residence.",
    location: "Whitefield",
    urgency: "this_week",
    timeline: "This week",
    stated_budget: "₹16,000",
    estimated_value: 16000,
    status: "Qualified",
    daysOffsetFollowUp: 0, // Due today
    daysAgoCreated: 5,
    ai_summary: "Repeat customer requesting annual maintenance renewal for 4 residential units.",
    recommended_action: "Send renewal invoice with 10% loyalty discount.",
    aiPurchaseIntentSignal: 26,
    aiEngagementSignal: 16,
  },
  {
    full_name: "Ananya Verma (Demo)",
    phone: null,
    telegram_username: "ananya_v_demo",
    source: "telegram",
    service_interest: "Emergency AC Repair",
    notes: "Bedroom AC leaking water heavily and tripping MCB. Asked for urgent technician visit.",
    location: "HSR Layout",
    urgency: "immediate",
    timeline: "Today",
    stated_budget: "₹1,500 - ₹3,000",
    estimated_value: 2800,
    status: "Contacted",
    daysOffsetFollowUp: -1,
    daysAgoCreated: 2,
    ai_summary: "Urgent water leakage & electrical tripping issue; customer contacted via Telegram.",
    recommended_action: "Confirm technician ETA and share WhatsApp/Telegram confirmation.",
    aiPurchaseIntentSignal: 25,
    aiEngagementSignal: 17,
  },
  {
    full_name: "Karthik Reddy (Demo)",
    phone: "+91 97400 22334",
    telegram_username: null,
    source: "website",
    service_interest: "Split AC Installation",
    notes: "Office expansion: 5 new split AC units + outdoor stand fabrication.",
    location: "MG Road",
    urgency: "this_week",
    timeline: "Within 5 days",
    stated_budget: "₹45,000",
    estimated_value: 45000,
    status: "Qualified",
    daysOffsetFollowUp: -3, // Overdue high value!
    daysAgoCreated: 6,
    ai_summary: "High-value commercial office installation for 5 units.",
    recommended_action: "Schedule site survey with B2B installation lead today.",
    aiPurchaseIntentSignal: 28,
    aiEngagementSignal: 16,
  },
  {
    full_name: "Sneha Iyer (Demo)",
    phone: "+91 96320 99881",
    telegram_username: "sneha_iyer_demo",
    source: "telegram",
    service_interest: "Jet Pump Deep Servicing",
    notes: "Routine pre-summer servicing for 2 split ACs.",
    location: "Jayanagar",
    urgency: "this_week",
    timeline: "Saturday morning",
    stated_budget: "₹1,400",
    estimated_value: 1400,
    status: "Converted",
    daysOffsetFollowUp: 5,
    daysAgoCreated: 8,
    ai_summary: "Completed booking for 2x jet pump deep servicing on Saturday.",
    recommended_action: "Request Google review after service completion.",
    aiPurchaseIntentSignal: 24,
    aiEngagementSignal: 15,
  },
  {
    full_name: "Arjun Kapoor (Demo)",
    phone: null,
    telegram_username: "arjun_k_demo",
    source: "telegram",
    service_interest: "AC Gas Refill & Leak Check",
    notes: "Asked only for R32 gas refill price; has not confirmed location or booking.",
    location: "Unknown",
    urgency: "exploring",
    timeline: "Next month maybe",
    stated_budget: "Checking rates",
    estimated_value: 2200,
    status: "New",
    daysOffsetFollowUp: 3,
    daysAgoCreated: 1,
    ai_summary: "Low-intent price enquiry for R32 gas refill.",
    recommended_action: "Send transparent price range and offer free leak check with refill.",
    aiPurchaseIntentSignal: 10,
    aiEngagementSignal: 8,
  },
  {
    full_name: "Deepak Joshi (Demo)",
    phone: "+91 98860 55443",
    telegram_username: null,
    source: "csv",
    service_interest: "Jet Pump Deep Servicing",
    notes: "Past customer list import. Last serviced 8 months ago.",
    location: "Malleshwaram",
    urgency: "this_month",
    timeline: "This month",
    stated_budget: "₹1,200",
    estimated_value: 1200,
    status: "Contacted",
    daysOffsetFollowUp: 0,
    daysAgoCreated: 7,
    ai_summary: "Imported repeat customer due for seasonal AC servicing.",
    recommended_action: "Send seasonal checkup reminder on WhatsApp.",
    aiPurchaseIntentSignal: 16,
    aiEngagementSignal: 11,
  },
  {
    full_name: "Meera Krishnan (Demo)",
    phone: "+91 99801 33445",
    telegram_username: "meera_k_demo",
    source: "telegram",
    service_interest: "Emergency AC Repair",
    notes: "Outdoor unit fan making loud noise; needs inspection.",
    location: "JP Nagar",
    urgency: "this_week",
    timeline: "In 2 days",
    stated_budget: "₹2,000 - ₹4,000",
    estimated_value: 3500,
    status: "New",
    daysOffsetFollowUp: 1,
    daysAgoCreated: 1,
    ai_summary: "Residential repair enquiry for noisy outdoor condenser fan.",
    recommended_action: "Confirm preferred morning/evening visit window.",
    aiPurchaseIntentSignal: 20,
    aiEngagementSignal: 14,
  },
  {
    full_name: "Siddharth Rao (Demo)",
    phone: "+91 98455 66778",
    telegram_username: null,
    source: "manual",
    service_interest: "Split AC Installation",
    notes: "Went with another local vendor due to earlier availability.",
    location: "Banashankari",
    urgency: "immediate",
    timeline: "Was urgent",
    stated_budget: "₹6,000",
    estimated_value: 6000,
    status: "Lost",
    daysOffsetFollowUp: -5,
    daysAgoCreated: 10,
    ai_summary: "Lost lead — customer needed same-day installation when slots were full.",
    recommended_action: "No immediate action; keep for future AMC outreach.",
    aiPurchaseIntentSignal: 22,
    aiEngagementSignal: 12,
  },
  {
    full_name: "Neha Gupta (Demo)",
    phone: null,
    telegram_username: "neha_gupta_demo",
    source: "telegram",
    service_interest: "Annual Maintenance Contract (AMC)",
    notes: "Boutique studio with 2 split ACs; comparing annual plans.",
    location: "Sadashivanagar",
    urgency: "this_month",
    timeline: "Within 2 weeks",
    stated_budget: "₹8,000",
    estimated_value: 8000,
    status: "Contacted",
    daysOffsetFollowUp: 2,
    daysAgoCreated: 4,
    ai_summary: "Warm commercial studio lead comparing AMC packages.",
    recommended_action: "Share 2-visit vs 4-visit AMC comparison sheet.",
    aiPurchaseIntentSignal: 17,
    aiEngagementSignal: 14,
  },
  {
    full_name: "Farhan Ali (Demo)",
    phone: "+91 97390 12121",
    telegram_username: null,
    source: "website",
    service_interest: "AC Gas Refill & Leak Check",
    notes: "Booked and completed gas top-up + valve replacement.",
    location: "Frazer Town",
    urgency: "immediate",
    timeline: "Completed",
    stated_budget: "₹3,800",
    estimated_value: 3800,
    status: "Converted",
    daysOffsetFollowUp: 14,
    daysAgoCreated: 9,
    ai_summary: "Converted repair job with gas top-up and valve fix.",
    recommended_action: "Follow up in 2 weeks to verify cooling performance.",
    aiPurchaseIntentSignal: 26,
    aiEngagementSignal: 16,
  },
];

export async function seedDemoLeadsForBusiness(
  supabase: SupabaseClient,
  businessId: string
): Promise<{ insertedCount: number }> {
  const now = Date.now();
  const leadsToInsert = DEMO_LEAD_TEMPLATES.map((tpl) => {
    const scored = calculateLeadScore({
      serviceInterest: tpl.service_interest,
      urgency: tpl.urgency,
      statedBudget: tpl.stated_budget,
      estimatedValue: tpl.estimated_value,
      typicalMinValue: DEMO_BUSINESS_DEFAULTS.typical_min_value,
      typicalMaxValue: DEMO_BUSINESS_DEFAULTS.typical_max_value,
      fullName: tpl.full_name,
      phone: tpl.phone,
      telegramUsername: tpl.telegram_username,
      location: tpl.location,
      notes: tpl.notes,
      aiPurchaseIntentSignal: tpl.aiPurchaseIntentSignal,
      aiEngagementSignal: tpl.aiEngagementSignal,
    });

    const createdAt = new Date(now - tpl.daysAgoCreated * 86400000).toISOString();
    const nextFollowUpAt = new Date(now + tpl.daysOffsetFollowUp * 86400000).toISOString();

    return {
      business_id: businessId,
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
      status: tpl.status,
      lead_score: scored.lead_score,
      score_band: scored.score_band,
      score_breakdown: scored.score_breakdown,
      ai_summary: tpl.ai_summary,
      recommended_action: tpl.recommended_action,
      is_demo: true,
      next_follow_up_at: nextFollowUpAt,
      created_at: createdAt,
    };
  });

  const { data: insertedLeads, error } = await supabase
    .from("leads")
    .insert(leadsToInsert)
    .select("id, full_name, next_follow_up_at, status, service_interest, recommended_action, estimated_value, telegram_username");

  if (error) {
    throw error;
  }

  if (insertedLeads && insertedLeads.length > 0) {
    const activities = insertedLeads.map((lead) => ({
      business_id: businessId,
      lead_id: lead.id,
      activity_type: "demo_seeded",
      title: "Demo lead created",
      description: `Synthetic demonstration record for ${lead.service_interest}`,
    }));
    await supabase.from("lead_activities").insert(activities);

    const pendingFollowUps = insertedLeads
      .filter((l) => l.status !== "Converted" && l.status !== "Lost" && l.next_follow_up_at)
      .slice(0, 6)
      .map((l) => ({
        business_id: businessId,
        lead_id: l.id,
        channel: "whatsapp",
        message_text: `Hi ${l.full_name.replace(" (Demo)", "")}, following up from CoolCare AC Services regarding your ${l.service_interest} enquiry. Would you like us to confirm a technician slot?`,
        status: "pending",
        due_at: l.next_follow_up_at!,
      }));

    if (pendingFollowUps.length > 0) {
      await supabase.from("follow_up_drafts").insert(pendingFollowUps);
    }

    // Seed synthetic payment & installment examples on Converted/Qualified demo leads
    const convertedDemo = insertedLeads.filter((l) => l.status === "Converted");
    for (const cLead of convertedDemo) {
      const val = Number(cLead.estimated_value) || 2000;
      await supabase.from("payments").insert({
        business_id: businessId,
        lead_id: cLead.id,
        amount: val,
        payment_method: "UPI",
        transaction_reference: `DEMO_UTR_${cLead.id.slice(0, 6).toUpperCase()}`,
        status: "paid",
        notes: "Synthetic demonstration payment",
      });
      await supabase.from("leads").update({
        initial_estimated_value: val,
        quoted_amount: val,
        final_deal_value: val,
        payment_status: "paid",
      }).eq("id", cLead.id);
    }

    const qualifiedDemo = insertedLeads.find((l) => l.status === "Qualified");
    if (qualifiedDemo) {
      const dealVal = Number(qualifiedDemo.estimated_value) || 14500;
      const inst1 = Math.round(dealVal / 2);
      const inst2 = dealVal - inst1;
      const d1 = new Date(now + 3 * 86400000).toISOString().slice(0, 10);
      const d2 = new Date(now + 10 * 86400000).toISOString().slice(0, 10);
      await supabase.from("payment_installments").insert([
        {
          business_id: businessId,
          lead_id: qualifiedDemo.id,
          installment_number: 1,
          due_date: d1,
          amount_due: inst1,
          amount_paid: 0,
          status: "pending",
          notes: "Synthetic demo advance",
        },
        {
          business_id: businessId,
          lead_id: qualifiedDemo.id,
          installment_number: 2,
          due_date: d2,
          amount_due: inst2,
          amount_paid: 0,
          status: "pending",
          notes: "Synthetic demo completion",
        },
      ]);
    }

    // Seed one synthetic demo conversation history
    const tgDemoLead = insertedLeads.find((l) => l.telegram_username);
    if (tgDemoLead) {
      const { data: demoConv } = await supabase
        .from("conversations")
        .upsert(
          {
            business_id: businessId,
            lead_id: tgDemoLead.id,
            channel: "telegram",
            external_chat_id: `demo_chat_${tgDemoLead.id.slice(0, 8)}`,
            external_username: tgDemoLead.telegram_username,
            customer_name: tgDemoLead.full_name,
            agent_mode: "ai",
            status: "open",
            unread_count: 1,
          },
          { onConflict: "business_id,channel,external_chat_id" }
        )
        .select("id")
        .single();

      if (demoConv) {
        await supabase.from("conversation_messages").insert([
          {
            business_id: businessId,
            conversation_id: demoConv.id,
            direction: "inbound",
            sender_type: "customer",
            content: `[Synthetic Demo] Hi, I need ${tgDemoLead.service_interest} urgently.`,
            delivery_status: "received",
          },
          {
            business_id: businessId,
            conversation_id: demoConv.id,
            direction: "outbound",
            sender_type: "ai",
            content: `[Synthetic Demo] Welcome to CoolCare AC Services! I've recorded your ${tgDemoLead.service_interest} enquiry for our team.`,
            delivery_status: "sent",
          },
        ]);
      }
    }
  }

  return { insertedCount: insertedLeads?.length ?? 0 };
}
