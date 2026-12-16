import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { VerificationQueueClient } from "@/components/payments/verification-queue-client";
import type {
  PaymentVerificationEvidence,
  PaymentVerificationRequest,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function PaymentVerificationPage() {
  const { business } = await getAuthenticatedBusiness();
  if (!business) return null;

  const supabase = await createClient();
  const supabaseAdmin = createAdminClient();

  const { data: rows } = await supabase
    .from("payment_verification_requests")
    .select("*, lead:leads(*), installment:payment_installments(*)")
    .eq("business_id", business.id)
    .eq("status", "pending_verification")
    .order("created_at", { ascending: false });

  const requests = (rows ?? []) as PaymentVerificationRequest[];
  const reqIds = requests.map((r) => r.id);

  const evidenceMap = new Map<string, PaymentVerificationEvidence[]>();
  if (reqIds.length > 0) {
    const { data: evRows } = await supabase
      .from("payment_verification_evidence")
      .select("*")
      .eq("business_id", business.id)
      .in("verification_request_id", reqIds);

    for (const ev of (evRows ?? []) as PaymentVerificationEvidence[]) {
      const { data: signed } = await supabaseAdmin.storage
        .from(ev.storage_bucket)
        .createSignedUrl(ev.storage_path, 300);
      const arr = evidenceMap.get(ev.verification_request_id) ?? [];
      arr.push({ ...ev, signedUrl: signed?.signedUrl ?? null });
      evidenceMap.set(ev.verification_request_id, arr);
    }
  }

  const enriched = requests.map((r) => ({
    ...r,
    evidence: evidenceMap.get(r.id) ?? [],
  }));

  return <VerificationQueueClient initialVerifications={enriched} currency={business.currency} />;
}
