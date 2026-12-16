import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { onboardingSchema } from "@/schemas";

export async function PATCH(request: Request) {
  const { business } = await getAuthenticatedBusiness();
  if (!business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = onboardingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid settings" },
      { status: 400 }
    );
  }

  const servicesArray = parsed.data.services
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("businesses")
    .update({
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
    })
    .eq("id", business.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ business: updated });
}
