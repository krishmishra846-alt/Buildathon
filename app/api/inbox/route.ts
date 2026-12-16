import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";

export async function GET(request: Request) {
  const { business } = await getAuthenticatedBusiness();
  if (!business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const conversationId = searchParams.get("conversationId");
  const supabase = await createClient();

  const { data: conversations } = await supabase
    .from("conversations")
    .select("*, lead:leads(*)")
    .eq("business_id", business.id)
    .order("last_message_at", { ascending: false });

  let messages: unknown[] = [];
  if (conversationId) {
    const { data: msgRows } = await supabase
      .from("conversation_messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .eq("business_id", business.id)
      .order("created_at", { ascending: true });
    messages = msgRows ?? [];

    // Mark conversation as read
    await supabase
      .from("conversations")
      .update({ unread_count: 0 })
      .eq("id", conversationId)
      .eq("business_id", business.id);
  }

  return NextResponse.json({
    conversations: conversations ?? [],
    messages,
  });
}
