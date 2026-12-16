import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { LeadDetailClient } from "@/components/leads/lead-detail-client";
import type {
  BusinessPaymentSettings,
  Conversation,
  DealThankYouLog,
  FollowUpDraft,
  Lead,
  LeadActivity,
  PaymentAuditLog,
  PaymentInstallment,
  PaymentRecord,
  PaymentReminderLog,
  PaymentVerificationRequest,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function LeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { business } = await getAuthenticatedBusiness();
  if (!business) return null;

  const { id } = await params;
  const supabase = await createClient();

  const [
    { data: lead },
    { data: activities },
    { data: conversation },
    { data: followUps },
    paymentsRes,
    installmentsRes,
    reminderLogsRes,
    verificationsRes,
    thankYouRes,
    paymentSettingsRes,
    auditLogsRes,
  ] = await Promise.all([
    supabase
      .from("leads")
      .select("*")
      .eq("id", id)
      .eq("business_id", business.id)
      .single(),
    supabase
      .from("lead_activities")
      .select("*")
      .eq("lead_id", id)
      .eq("business_id", business.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("conversations")
      .select("*")
      .eq("lead_id", id)
      .eq("business_id", business.id)
      .limit(1)
      .maybeSingle(),
    supabase
      .from("follow_up_drafts")
      .select("*")
      .eq("lead_id", id)
      .eq("business_id", business.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("payments")
      .select("*")
      .eq("lead_id", id)
      .eq("business_id", business.id)
      .order("payment_date", { ascending: false }),
    supabase
      .from("payment_installments")
      .select("*")
      .eq("lead_id", id)
      .eq("business_id", business.id)
      .order("installment_number", { ascending: true }),
    supabase
      .from("payment_reminder_logs")
      .select("*")
      .eq("lead_id", id)
      .eq("business_id", business.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("payment_verification_requests")
      .select("*")
      .eq("lead_id", id)
      .eq("business_id", business.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("deal_thank_you_logs")
      .select("*")
      .eq("lead_id", id)
      .eq("business_id", business.id)
      .limit(1)
      .maybeSingle(),
    supabase
      .from("business_payment_settings")
      .select("*")
      .eq("business_id", business.id)
      .maybeSingle(),
    supabase
      .from("payment_audit_logs")
      .select("*")
      .eq("lead_id", id)
      .eq("business_id", business.id)
      .order("created_at", { ascending: false }),
  ]);

  if (!lead) {
    notFound();
  }

  return (
    <LeadDetailClient
      lead={lead as Lead}
      currency={business.currency}
      businessName={business.name}
      activities={(activities ?? []) as LeadActivity[]}
      conversation={(conversation as Conversation | null) ?? null}
      followUps={(followUps ?? []) as FollowUpDraft[]}
      initialPayments={(paymentsRes.error ? [] : paymentsRes.data ?? []) as PaymentRecord[]}
      initialInstallments={
        (installmentsRes.error ? [] : installmentsRes.data ?? []) as PaymentInstallment[]
      }
      initialReminderLogs={
        (reminderLogsRes.error ? [] : reminderLogsRes.data ?? []) as PaymentReminderLog[]
      }
      initialVerifications={
        (verificationsRes.error ? [] : verificationsRes.data ?? []) as PaymentVerificationRequest[]
      }
      thankYouLog={(thankYouRes.error ? null : thankYouRes.data) as DealThankYouLog | null}
      paymentSettings={
        (paymentSettingsRes.error ? null : paymentSettingsRes.data) as BusinessPaymentSettings | null
      }
      initialAuditLogs={(auditLogsRes.error ? [] : auditLogsRes.data ?? []) as PaymentAuditLog[]}
    />
  );
}
