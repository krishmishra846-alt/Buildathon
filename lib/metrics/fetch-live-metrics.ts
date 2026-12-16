import { createClient } from "@/lib/supabase/server";
import {
  computeRevenueAndPipelineMetrics,
  type LiveMetricsPayload,
} from "@/lib/metrics/revenue";
import type {
  Business,
  FollowUpDraft,
  Lead,
  LeadActivity,
  PaymentInstallment,
  PaymentRecord,
} from "@/types/database";

export async function fetchLiveMetricsForBusiness(
  business: Business
): Promise<LiveMetricsPayload> {
  const supabase = await createClient();

  const [leadsRes, followUpsRes, activitiesRes, paymentsRes, installmentsRes] =
    await Promise.all([
      supabase
        .from("leads")
        .select("*")
        .eq("business_id", business.id)
        .order("created_at", { ascending: false }),
      supabase.from("follow_up_drafts").select("*").eq("business_id", business.id),
      supabase
        .from("lead_activities")
        .select("*")
        .eq("business_id", business.id)
        .order("created_at", { ascending: false })
        .limit(8),
      supabase
        .from("payments")
        .select("*")
        .eq("business_id", business.id)
        .order("payment_date", { ascending: false }),
      supabase
        .from("payment_installments")
        .select("*")
        .eq("business_id", business.id)
        .order("due_date", { ascending: true }),
    ]);

  const leads = (leadsRes.data ?? []) as Lead[];
  const followUps = (followUpsRes.data ?? []) as FollowUpDraft[];
  const activities = (activitiesRes.data ?? []) as LeadActivity[];
  const payments = (paymentsRes.error ? [] : paymentsRes.data ?? []) as PaymentRecord[];
  const installments = (
    installmentsRes.error ? [] : installmentsRes.data ?? []
  ) as PaymentInstallment[];

  const metrics = computeRevenueAndPipelineMetrics(
    leads,
    followUps,
    Date.now(),
    payments,
    installments,
    activities
  );

  return {
    metrics,
    activities,
    currency: business.currency,
    businessName: business.name,
    updatedAt: new Date().toISOString(),
  };
}
