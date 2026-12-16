import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";

export async function PATCH(request: Request) {
  const { business } = await getAuthenticatedBusiness();
  if (!business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as {
    id: string;
    message_text?: string;
    status?: "pending" | "sent" | "completed" | "cancelled";
    due_at?: string;
    markContacted?: boolean;
  };

  if (!body.id) {
    return NextResponse.json({ error: "Missing follow-up draft id" }, { status: 400 });
  }

  const supabase = await createClient();
  const updates: Record<string, unknown> = {};
  if (body.message_text !== undefined) updates.message_text = body.message_text;
  if (body.due_at !== undefined) updates.due_at = body.due_at;
  if (body.status !== undefined) {
    updates.status = body.status;
    if (body.status === "completed") {
      updates.completed_at = new Date().toISOString();
    }
  }

  const { data: updated, error } = await supabase
    .from("follow_up_drafts")
    .update(updates)
    .eq("id", body.id)
    .eq("business_id", business.id)
    .select("*, lead:leads(*)")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (body.markContacted && updated?.lead_id) {
    await supabase
      .from("leads")
      .update({
        last_contacted_at: new Date().toISOString(),
        status: updated.lead?.status === "New" ? "Contacted" : updated.lead?.status,
      })
      .eq("id", updated.lead_id);

    await supabase.from("lead_activities").insert({
      business_id: business.id,
      lead_id: updated.lead_id,
      activity_type: "followup_completed",
      title: "Follow-up marked contacted",
      description: updated.message_text.slice(0, 120),
    });
  }

  return NextResponse.json({ draft: updated });
}
