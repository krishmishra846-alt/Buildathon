import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { onboardingSchema } from "@/schemas";
import { seedDemoLeadsForBusiness } from "@/lib/demo-seed";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = onboardingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const servicesArray = parsed.data.services
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const entryToken = randomBytes(8).toString("hex");

    const { data: business, error } = await supabase
      .from("businesses")
      .insert({
        owner_id: user.id,
        name: parsed.data.name,
        industry: parsed.data.industry,
        services: servicesArray,
        target_customers: parsed.data.target_customers,
        typical_min_value: parsed.data.typical_min_value,
        typical_max_value: parsed.data.typical_max_value,
        currency: parsed.data.currency,
        preferred_language: parsed.data.preferred_language,
        preferred_tone: parsed.data.preferred_tone,
        location: parsed.data.location,
        entry_token: entryToken,
        is_demo: false,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Create default channel connection records
    await supabase.from("channel_connections").upsert([
      {
        business_id: business.id,
        channel: "telegram",
        account_name: process.env.TELEGRAM_BOT_USERNAME || null,
        is_active: Boolean(process.env.TELEGRAM_BOT_TOKEN),
        config_metadata: { entry_token: entryToken },
      },
      {
        business_id: business.id,
        channel: "whatsapp",
        account_name: null,
        is_active: false,
        config_metadata: { status: "coming_soon" },
      },
    ]);

    if (body.seedDemoLeads === true) {
      await seedDemoLeadsForBusiness(supabase, business.id);
    }

    return NextResponse.json({ business }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save onboarding" },
      { status: 500 }
    );
  }
}
