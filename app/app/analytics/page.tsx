import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { fetchLiveMetricsForBusiness } from "@/lib/metrics/fetch-live-metrics";
import { AnalyticsLiveClient } from "@/components/analytics/analytics-live-client";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const { business } = await getAuthenticatedBusiness();
  if (!business) return null;

  const payload = await fetchLiveMetricsForBusiness(business);
  return <AnalyticsLiveClient initialData={payload} />;
}
