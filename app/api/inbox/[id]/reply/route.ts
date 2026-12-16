import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { sendTelegramMessage } from "@/lib/telegram/client";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { business } = await getAuthenticatedBusiness();
    if (!business) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const body = (await request.json()) as { text?: string };
    const text = body.text?.trim();
    if (!text) {
      return NextResponse.json({ error: "Message text is required" }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: conversation } = await supabase
      .from("conversations")
      .select("*")
      .eq("id", id)
      .eq("business_id", business.id)
      .single();

    if (!conversation) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }

    if (String(conversation.external_chat_id || "").startsWith("demo_chat_")) {
      return NextResponse.json(
        {
          error:
            "Sample demo conversations are read-only. Start a live chat via @Lead_Pu_Lse_bot to send real Telegram replies.",
        },
        { status: 400 }
      );
    }

    const sendResult = await sendTelegramMessage(conversation.external_chat_id, text);

    const { data: savedMessage, error } = await supabase
      .from("conversation_messages")
      .insert({
        business_id: business.id,
        conversation_id: conversation.id,
        direction: "outbound",
        sender_type: "owner",
        content: text,
        external_message_id: sendResult.messageId ?? null,
        delivery_status: sendResult.ok ? "sent" : "failed",
        metadata: sendResult.ok ? {} : { error: sendResult.error },
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await supabase
      .from("conversations")
      .update({
        last_message_at: new Date().toISOString(),
        unread_count: 0,
      })
      .eq("id", conversation.id);

    if (conversation.lead_id) {
      await supabase
        .from("leads")
        .update({ last_contacted_at: new Date().toISOString() })
        .eq("id", conversation.lead_id);

      await supabase.from("lead_activities").insert({
        business_id: business.id,
        lead_id: conversation.lead_id,
        activity_type: "owner_telegram_reply",
        title: "Owner replied via Telegram",
        description: text.slice(0, 120),
      });
    }

    if (!sendResult.ok) {
      return NextResponse.json(
        {
          message: savedMessage,
          warning: sendResult.error || "Saved locally, but Telegram delivery failed.",
        },
        { status: 207 }
      );
    }

    return NextResponse.json({ message: savedMessage }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send reply" },
      { status: 500 }
    );
  }
}
