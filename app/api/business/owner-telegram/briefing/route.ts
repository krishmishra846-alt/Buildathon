import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import {
  buildDailyBriefingForBusiness,
  sendTelegramInlineUrlMessage,
} from "@/lib/briefing/daily-briefing";
import { getDateInTimezone } from "@/lib/payments/reminders";

export async function POST() {
  const { business } = await getAuthenticatedBusiness();
  if (!business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createClient();
  const { data: link } = await supabase
    .from("owner_telegram_links")
    .select("*")
    .eq("business_id", business.id)
    .maybeSingle();

  if (!link?.is_verified || !link.telegram_chat_id) {
    return NextResponse.json(
      {
        error:
          "Owner Telegram is not connected yet. Click 'Connect Owner Telegram' and start the bot with the one-time link first.",
      },
      { status: 400 }
    );
  }

  const supabaseAdmin = createAdminClient();
  const tz = link.timezone || "Asia/Kolkata";
  const now = new Date();
  const briefing = await buildDailyBriefingForBusiness(supabaseAdmin, business, now, tz);
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://leadpulse-ai-iota.vercel.app";

  const sendRes = await sendTelegramInlineUrlMessage(
    link.telegram_chat_id,
    briefing.messageText,
    appUrl
  );

  const todayStr = getDateInTimezone(now, tz);
  await supabaseAdmin.from("daily_briefing_logs").upsert(
    {
      business_id: business.id,
      briefing_date: todayStr,
      channel: "telegram",
      status: sendRes.ok ? "sent" : "failed",
      telegram_message_id: sendRes.messageId ?? null,
      summary_text: briefing.messageText,
      sent_at: sendRes.ok ? now.toISOString() : null,
      error_message: sendRes.error ?? null,
    },
    { onConflict: "business_id,briefing_date,channel" }
  );

  if (!sendRes.ok) {
    return NextResponse.json(
      { error: sendRes.error || "Failed to deliver Telegram briefing" },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, briefing });
}
