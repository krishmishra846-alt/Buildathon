import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { runDailyPaymentReminders } from "@/lib/payments/reminders";
import { runDailyOwnerBriefings } from "@/lib/briefing/daily-briefing";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret && process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured" },
      { status: 401 }
    );
  }
  if (cronSecret) {
    const authHeader = request.headers.get("authorization");
    const altHeader = request.headers.get("x-cron-secret");
    if (authHeader !== `Bearer ${cronSecret}` && altHeader !== cronSecret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    const supabaseAdmin = createAdminClient();
    const now = new Date();
    const [reminderSummary, briefingSummary] = await Promise.all([
      runDailyPaymentReminders(supabaseAdmin, now),
      runDailyOwnerBriefings(supabaseAdmin, now),
    ]);
    return NextResponse.json({
      ok: true,
      ranAt: now.toISOString(),
      ...reminderSummary,
      ...briefingSummary,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cron execution failed" },
      { status: 500 }
    );
  }
}
