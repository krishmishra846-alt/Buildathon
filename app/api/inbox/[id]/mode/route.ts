import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { business } = await getAuthenticatedBusiness();
  if (!business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const body = (await request.json()) as {
    agent_mode?: "ai" | "human";
    status?: "open" | "resolved" | "archived";
  };

  const updates: Record<string, unknown> = {};
  if (body.agent_mode === "ai" || body.agent_mode === "human") {
    updates.agent_mode = body.agent_mode;
  }
  if (body.status) {
    updates.status = body.status;
  }

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("conversations")
    .update(updates)
    .eq("id", id)
    .eq("business_id", business.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ conversation: updated });
}
