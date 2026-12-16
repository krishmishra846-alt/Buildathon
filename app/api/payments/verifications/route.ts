import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import type {
  PaymentVerificationEvidence,
  PaymentVerificationRequest,
} from "@/types/database";

export async function GET(request: Request) {
  const { business } = await getAuthenticatedBusiness();
  if (!business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get("status") || "pending_verification";

  const supabase = await createClient();
  const supabaseAdmin = createAdminClient();

  let query = supabase
    .from("payment_verification_requests")
    .select("*, lead:leads(*), installment:payment_installments(*)")
    .eq("business_id", business.id)
    .order("created_at", { ascending: false });

  if (statusFilter !== "all") {
    query = query.eq("status", statusFilter);
  }

  const { data: requests, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const rows = (requests ?? []) as PaymentVerificationRequest[];
  const reqIds = rows.map((r) => r.id);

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
      const enriched: PaymentVerificationEvidence = {
        ...ev,
        signedUrl: signed?.signedUrl ?? null,
      };
      const arr = evidenceMap.get(ev.verification_request_id) ?? [];
      arr.push(enriched);
      evidenceMap.set(ev.verification_request_id, arr);
    }
  }

  const enrichedRows = rows.map((r) => ({
    ...r,
    evidence: evidenceMap.get(r.id) ?? [],
  }));

  return NextResponse.json({ verifications: enrichedRows, currency: business.currency });
}
