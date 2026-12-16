import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";

export async function GET() {
  const { business } = await getAuthenticatedBusiness();
  if (!business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("owner_telegram_links")
    .select("*")
    .eq("business_id", business.id)
    .maybeSingle();

  return NextResponse.json({ link: data ?? null });
}

export async function POST() {
  const { user, business } = await getAuthenticatedBusiness();
  if (!user || !business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const botUsername = process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "").trim();
  if (!botUsername) {
    return NextResponse.json(
      { error: "TELEGRAM_BOT_USERNAME is not configured." },
      { status: 400 }
    );
  }

  const token = randomBytes(12).toString("hex");
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const supabase = await createClient();
  const { data: saved, error } = await supabase
    .from("owner_telegram_links")
    .upsert(
      {
        business_id: business.id,
        owner_user_id: user.id,
        link_token: token,
        link_token_expires_at: expiresAt,
      },
      { onConflict: "business_id" }
    )
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    link: saved,
    deepLinkUrl: `https://t.me/${botUsername}?start=owner_${token}`,
  });
}

export async function PATCH(request: Request) {
  const { business } = await getAuthenticatedBusiness();
  if (!business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as {
    daily_briefing_enabled?: boolean;
    timezone?: string;
  };

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("owner_telegram_links")
    .update({
      daily_briefing_enabled: body.daily_briefing_enabled ?? true,
      timezone: body.timezone || "Asia/Kolkata",
    })
    .eq("business_id", business.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ link: updated });
}

export async function DELETE() {
  const { business } = await getAuthenticatedBusiness();
  if (!business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createClient();
  await supabase.from("owner_telegram_links").delete().eq("business_id", business.id);
  return NextResponse.json({ ok: true });
}
