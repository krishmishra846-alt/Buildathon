import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";

export async function POST() {
  const { business } = await getAuthenticatedBusiness();
  if (!business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const newToken = randomBytes(8).toString("hex");
  const supabase = await createClient();

  const { data: updated, error } = await supabase
    .from("businesses")
    .update({ entry_token: newToken })
    .eq("id", business.id)
    .select("entry_token")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const botUsername = process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "").trim() || "";
  return NextResponse.json({
    entry_token: updated.entry_token,
    deepLinkUrl: botUsername
      ? `https://t.me/${botUsername}?start=${updated.entry_token}`
      : null,
  });
}
