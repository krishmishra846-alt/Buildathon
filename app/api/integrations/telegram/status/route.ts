import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { getTelegramMe, getTelegramWebhookInfo } from "@/lib/telegram/client";

export async function GET() {
  const { business } = await getAuthenticatedBusiness();
  if (!business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [botInfo, webhookInfo] = await Promise.all([
    getTelegramMe(),
    getTelegramWebhookInfo(),
  ]);

  const checkedAt = new Date().toISOString();
  const supabase = await createClient();

  await supabase.from("channel_connections").upsert(
    {
      business_id: business.id,
      channel: "telegram",
      account_name: botInfo.username || process.env.TELEGRAM_BOT_USERNAME || null,
      is_active: botInfo.ok,
      config_metadata: {
        webhook_url: webhookInfo.url || null,
        pending_update_count: webhookInfo.pendingUpdateCount ?? 0,
      },
      last_checked_at: checkedAt,
    },
    { onConflict: "business_id,channel" }
  );

  return NextResponse.json({
    botInfo,
    webhookInfo,
    checkedAt,
    botUsername:
      botInfo.username ||
      process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "").trim() ||
      null,
    entryToken: business.entry_token || "demo",
  });
}
