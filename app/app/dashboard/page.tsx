import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { fetchLiveMetricsForBusiness } from "@/lib/metrics/fetch-live-metrics";
import { DashboardLiveClient } from "@/components/dashboard/dashboard-live-client";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { business } = await getAuthenticatedBusiness();
  if (!business) return null;

  const payload = await fetchLiveMetricsForBusiness(business);
  return (
    <DashboardLiveClient
      initialData={payload}
      isJudgeDemo={Boolean(business.is_demo && business.is_system_managed)}
    />
  );
}
