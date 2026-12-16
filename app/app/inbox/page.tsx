import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { UnifiedInboxClient } from "@/components/inbox/unified-inbox-client";
import type { Conversation, ConversationMessage } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ conversationId?: string }>;
}) {
  const { business } = await getAuthenticatedBusiness();
  if (!business) return null;

  const sp = await searchParams;
  const supabase = await createClient();

  const { data: convRows } = await supabase
    .from("conversations")
    .select("*, lead:leads(*)")
    .eq("business_id", business.id)
    .order("last_message_at", { ascending: false });

  const conversations = (convRows ?? []) as Conversation[];
  const selectedId =
    sp.conversationId && conversations.some((c) => c.id === sp.conversationId)
      ? sp.conversationId
      : conversations[0]?.id ?? null;

  let messages: ConversationMessage[] = [];
  if (selectedId) {
    const { data: msgRows } = await supabase
      .from("conversation_messages")
      .select("*")
      .eq("conversation_id", selectedId)
      .eq("business_id", business.id)
      .order("created_at", { ascending: true });
    messages = (msgRows ?? []) as ConversationMessage[];
  }

  const botUsername = process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "").trim() || "";
  const telegramBotUrl = botUsername
    ? `https://t.me/${botUsername}?start=${encodeURIComponent(business.entry_token || "demo")}`
    : null;

  return (
    <UnifiedInboxClient
      initialConversations={conversations}
      initialSelectedId={selectedId}
      initialMessages={messages}
      currency={business.currency}
      telegramBotUrl={telegramBotUrl}
    />
  );
}
