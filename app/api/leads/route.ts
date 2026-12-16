import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { leadFormSchema } from "@/schemas";
import { calculateLeadScore } from "@/lib/ai/scoring";

export async function GET() {
  const { business } = await getAuthenticatedBusiness();
  if (!business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createClient();
  const { data: leads, error } = await supabase
    .from("leads")
    .select("*")
    .eq("business_id", business.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ leads: leads ?? [] });
}

export async function POST(request: Request) {
  try {
    const { business } = await getAuthenticatedBusiness();
    if (!business) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = leadFormSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid lead data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const scored = calculateLeadScore({
      serviceInterest: data.service_interest,
      urgency: data.urgency,
      statedBudget: data.stated_budget,
      estimatedValue: data.estimated_value,
      typicalMinValue: business.typical_min_value,
      typicalMaxValue: business.typical_max_value,
      fullName: data.full_name,
      phone: data.phone,
      email: data.email,
      telegramUsername: data.telegram_username,
      location: data.location,
      notes: data.notes,
    });

    const supabase = await createClient();
    const { data: created, error } = await supabase
      .from("leads")
      .insert({
        business_id: business.id,
        full_name: data.full_name,
        phone: data.phone || null,
        email: data.email || null,
        telegram_username: data.telegram_username || null,
        source: data.source,
        service_interest: data.service_interest,
        notes: data.notes || null,
        location: data.location || null,
        urgency: data.urgency || null,
        timeline: data.timeline || null,
        stated_budget: data.stated_budget || null,
        estimated_value: data.estimated_value,
        status: data.status,
        lead_score: scored.lead_score,
        score_band: scored.score_band,
        score_breakdown: scored.score_breakdown,
        ai_summary: data.notes || `${data.service_interest} enquiry from ${data.full_name}`,
        recommended_action:
          scored.score_band === "Hot"
            ? "Contact immediately to confirm service booking."
            : "Schedule follow-up message.",
        next_follow_up_at: data.next_follow_up_at || new Date(Date.now() + 86400000).toISOString(),
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await supabase.from("lead_activities").insert({
      business_id: business.id,
      lead_id: created.id,
      activity_type: "lead_created",
      title: "Lead created manually",
      description: `${created.full_name} — ${created.service_interest} (Score ${created.lead_score})`,
    });

    return NextResponse.json({ lead: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create lead" },
      { status: 500 }
    );
  }
}
