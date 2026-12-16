import { NextResponse } from "next/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { fetchLiveMetricsForBusiness } from "@/lib/metrics/fetch-live-metrics";

export async function GET() {
  const { business } = await getAuthenticatedBusiness();
  if (!business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const payload = await fetchLiveMetricsForBusiness(business);
  return NextResponse.json(payload);
}
