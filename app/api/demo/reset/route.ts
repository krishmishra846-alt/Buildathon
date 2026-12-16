import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { seedDemoLeadsForBusiness } from "@/lib/demo-seed";

export async function POST() {
  const { business } = await getAuthenticatedBusiness();
  if (!business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Safety guard: NEVER reset a real customer workspace
  if (!business.is_demo) {
    return NextResponse.json(
      {
        error:
          "Demo reset is restricted strictly to demonstration workspaces (is_demo = true).",
      },
      { status: 403 }
    );
  }

  const supabase = await createClient();

  // Delete demo leads (cascades to activities, follow-ups, installments, etc.) & demo conversations
  await supabase.from("leads").delete().eq("business_id", business.id).eq("is_demo", true);
  await supabase
    .from("conversations")
    .delete()
    .eq("business_id", business.id)
    .like("external_chat_id", "demo_chat_%");

  const { insertedCount } = await seedDemoLeadsForBusiness(supabase, business.id);

  return NextResponse.json({
    ok: true,
    insertedCount,
    message: `Reset demonstration workspace (${business.name}) with ${insertedCount} synthetic leads.`,
  });
}
