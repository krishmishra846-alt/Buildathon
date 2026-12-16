import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { DEMO_BUSINESS_DEFAULTS, seedDemoLeadsForBusiness } from "@/lib/demo-seed";

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Check if user already has a business
    const { data: existing } = await supabase
      .from("businesses")
      .select("*")
      .eq("owner_id", user.id)
      .limit(1);

    let business = existing?.[0];

    if (!business) {
      const { data: created, error } = await supabase
        .from("businesses")
        .insert({
          owner_id: user.id,
          name: DEMO_BUSINESS_DEFAULTS.name,
          industry: DEMO_BUSINESS_DEFAULTS.industry,
          services: DEMO_BUSINESS_DEFAULTS.services,
          target_customers: DEMO_BUSINESS_DEFAULTS.target_customers,
          location: DEMO_BUSINESS_DEFAULTS.location,
          preferred_language: DEMO_BUSINESS_DEFAULTS.preferred_language,
          preferred_tone: DEMO_BUSINESS_DEFAULTS.preferred_tone,
          typical_min_value: DEMO_BUSINESS_DEFAULTS.typical_min_value,
          typical_max_value: DEMO_BUSINESS_DEFAULTS.typical_max_value,
          currency: DEMO_BUSINESS_DEFAULTS.currency,
          entry_token: `biz_${user.id.slice(0, 12)}`,
          is_demo: true,
          is_system_managed: false,
        })
        .select("*")
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      business = created;
    }

    const { insertedCount } = await seedDemoLeadsForBusiness(supabase, business.id);

    return NextResponse.json({
      business,
      insertedCount,
      message: `Loaded ${insertedCount} demonstration leads for ${business.name}.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load demo workspace" },
      { status: 500 }
    );
  }
}
