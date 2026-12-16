import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { calculateLeadScore } from "@/lib/ai/scoring";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { business } = await getAuthenticatedBusiness();
    if (!business) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const body = await request.json();
    const supabase = await createClient();

    const { data: existing } = await supabase
      .from("leads")
      .select("*")
      .eq("id", id)
      .eq("business_id", business.id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    if (
      body.status === "Converted" &&
      existing.status !== "Converted" &&
      body.ownerConfirmedConversion !== true
    ) {
      return NextResponse.json(
        {
          error:
            "Business-owner confirmation is required before marking a lead as Converted.",
        },
        { status: 400 }
      );
    }

    // Recalculate score if requested or if scoring-relevant fields changed
    const shouldRecalculate =
      body.recalculate === true ||
      body.service_interest !== undefined ||
      body.urgency !== undefined ||
      body.estimated_value !== undefined ||
      body.stated_budget !== undefined;

    const updates: Record<string, unknown> = {};
    const allowedFields = [
      "full_name",
      "phone",
      "email",
      "telegram_username",
      "service_interest",
      "notes",
      "location",
      "urgency",
      "timeline",
      "stated_budget",
      "estimated_value",
      "status",
      "next_follow_up_at",
      "last_contacted_at",
    ];

    for (const key of allowedFields) {
      if (body[key] !== undefined) {
        updates[key] = body[key];
      }
    }

    if (body.status === "Converted" && body.ownerConfirmedConversion === true) {
      const confirmedDeal = Number(
        body.estimated_value ?? existing.final_deal_value ?? existing.estimated_value ?? 0
      );
      updates.final_deal_value = confirmedDeal;
      updates.estimated_value = confirmedDeal;
      if (existing.quoted_amount != null) {
        updates.discount_amount = Math.max(Number(existing.quoted_amount) - confirmedDeal, 0);
      }
    }

    if (shouldRecalculate) {
      const scored = calculateLeadScore({
        serviceInterest: (updates.service_interest as string) ?? existing.service_interest,
        urgency: (updates.urgency as string) ?? existing.urgency,
        statedBudget: (updates.stated_budget as string) ?? existing.stated_budget,
        estimatedValue: Number(updates.estimated_value ?? existing.estimated_value),
        typicalMinValue: business.typical_min_value,
        typicalMaxValue: business.typical_max_value,
        fullName: (updates.full_name as string) ?? existing.full_name,
        phone: (updates.phone as string) ?? existing.phone,
        email: (updates.email as string) ?? existing.email,
        telegramUsername: (updates.telegram_username as string) ?? existing.telegram_username,
        location: (updates.location as string) ?? existing.location,
        notes: (updates.notes as string) ?? existing.notes,
      });

      updates.lead_score = scored.lead_score;
      updates.score_band = scored.score_band;
      updates.score_breakdown = scored.score_breakdown;
    }

    const { data: updated, error } = await supabase
      .from("leads")
      .update(updates)
      .eq("id", id)
      .eq("business_id", business.id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (body.noteText) {
      await supabase.from("lead_activities").insert({
        business_id: business.id,
        lead_id: id,
        activity_type: "note_added",
        title: "Owner note added",
        description: String(body.noteText),
      });
    } else if (body.status && body.status !== existing.status) {
      await supabase.from("lead_activities").insert({
        business_id: business.id,
        lead_id: id,
        activity_type: body.status === "Converted" ? "lead_converted" : "status_changed",
        title:
          body.status === "Converted"
            ? `Deal converted (Owner Confirmed): ${updated.estimated_value}`
            : `Status updated to ${body.status}`,
        description: `Moved from ${existing.status} to ${body.status}`,
      });
    } else if (body.recalculate) {
      await supabase.from("lead_activities").insert({
        business_id: business.id,
        lead_id: id,
        activity_type: "score_recalculated",
        title: `Lead score recalculated: ${updated.lead_score}/100 (${updated.score_band})`,
      });
    }

    return NextResponse.json({ lead: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update lead" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { business } = await getAuthenticatedBusiness();
  if (!business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const supabase = await createClient();

  const { error } = await supabase
    .from("leads")
    .delete()
    .eq("id", id)
    .eq("business_id", business.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
