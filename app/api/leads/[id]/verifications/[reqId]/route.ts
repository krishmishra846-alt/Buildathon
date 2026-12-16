import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { triggerFinalThankYouIfEligible } from "@/lib/payments/reminders";
import { sendTelegramMessage } from "@/lib/telegram/client";
import { formatCurrency } from "@/lib/utils";
import type {
  Lead,
  PaymentInstallment,
  PaymentMethod,
  PaymentRecord,
} from "@/types/database";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; reqId: string }> }
) {
  try {
    const { user, business } = await getAuthenticatedBusiness();
    if (!user || !business) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id, reqId } = await context.params;
    const body = (await request.json()) as {
      action: "verify" | "approve" | "reject";
      amount?: number;
      payment_method?: PaymentMethod;
      transaction_reference?: string;
      rejection_reason?: string;
      notes?: string;
    };

    const supabase = await createClient();
    const supabaseAdmin = createAdminClient();

    const { data: reqRow } = await supabase
      .from("payment_verification_requests")
      .select("*")
      .eq("id", reqId)
      .eq("lead_id", id)
      .eq("business_id", business.id)
      .single();

    if (!reqRow) {
      return NextResponse.json({ error: "Verification request not found" }, { status: 404 });
    }

    if (reqRow.status !== "pending_verification" && reqRow.status !== "pending_review") {
      return NextResponse.json(
        { error: `This verification request has already been ${reqRow.status}.` },
        { status: 409 }
      );
    }

    // REJECT FLOW
    if (body.action === "reject") {
      const reason = (body.rejection_reason ?? body.notes ?? "").trim();
      if (!reason) {
        return NextResponse.json(
          { error: "A rejection reason is required when rejecting payment proof." },
          { status: 400 }
        );
      }

      const { data: rejected, error: rejErr } = await supabase
        .from("payment_verification_requests")
        .update({
          status: "rejected",
          rejection_reason: reason,
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
          notes: body.notes || reqRow.notes,
        })
        .eq("id", reqId)
        .eq("business_id", business.id)
        .select("*")
        .single();

      if (rejErr) {
        return NextResponse.json({ error: rejErr.message }, { status: 500 });
      }

      await supabaseAdmin.from("payment_audit_logs").insert({
        business_id: business.id,
        lead_id: id,
        verification_request_id: reqId,
        event_type: "payment_rejected",
        actor_type: "owner",
        actor_id: user.id,
        details: { rejection_reason: reason },
      });

      await supabase.from("lead_activities").insert({
        business_id: business.id,
        lead_id: id,
        activity_type: "payment_proof_rejected",
        title: "Customer payment proof rejected",
        description: `Reason: ${reason}`,
      });

      if (reqRow.telegram_chat_id) {
        const msg = [
          "We could not verify your payment submission.",
          "",
          `Reason: ${reason}`,
          "",
          `Please review your transaction details and submit the correct proof using /pay or contact ${business.name}.`,
        ].join("\n");
        await sendTelegramMessage(reqRow.telegram_chat_id, msg);
      }

      return NextResponse.json({ verification: rejected });
    }

    // ATOMIC APPROVE FLOW
    const confirmedAmount = Number(body.amount ?? reqRow.claimed_amount ?? 0);
    if (!Number.isFinite(confirmedAmount) || confirmedAmount <= 0) {
      return NextResponse.json(
        { error: "A positive confirmed payment amount is required." },
        { status: 400 }
      );
    }

    const method: PaymentMethod = body.payment_method ?? reqRow.payment_method ?? "UPI";
    const txRef = (body.transaction_reference ?? reqRow.transaction_reference)?.trim() || null;

    const { data: rpcResult, error: rpcError } = await supabaseAdmin.rpc(
      "approve_payment_verification_request",
      {
        p_request_id: reqId,
        p_business_id: business.id,
        p_reviewer_id: user.id,
        p_confirmed_amount: confirmedAmount,
        p_payment_method: method,
        p_transaction_reference: txRef,
        p_notes: body.notes || "Owner-approved Telegram payment proof",
      }
    );

    if (rpcError) {
      return NextResponse.json({ error: rpcError.message }, { status: 400 });
    }

    const remainingBalance = Number(
      (rpcResult as { remaining_balance?: number } | null)?.remaining_balance ?? 0
    );

    // Fetch updated state for response & final thank-you check
    const [
      { data: updatedLead },
      { data: updatedPayments },
      { data: updatedInstallments },
      { data: updatedVerification },
    ] = await Promise.all([
      supabase.from("leads").select("*").eq("id", id).single(),
      supabase
        .from("payments")
        .select("*")
        .eq("lead_id", id)
        .order("payment_date", { ascending: false }),
      supabase
        .from("payment_installments")
        .select("*")
        .eq("lead_id", id)
        .order("installment_number", { ascending: true }),
      supabase.from("payment_verification_requests").select("*").eq("id", reqId).single(),
    ]);

    await supabase.from("lead_activities").insert({
      business_id: business.id,
      lead_id: id,
      activity_type: "payment_proof_verified",
      title: `Customer payment approved: ${formatCurrency(confirmedAmount, business.currency)}`,
      description: `${txRef ? `UTR: ${txRef} · ` : ""}Remaining balance: ${formatCurrency(
        remainingBalance,
        business.currency
      )}`,
    });

    // Notify customer on Telegram
    if (reqRow.telegram_chat_id) {
      const approvalMsg = [
        `✅ Your payment of ${formatCurrency(confirmedAmount, business.currency)} has been verified by ${business.name}.`,
        "",
        `Your remaining balance is ${formatCurrency(remainingBalance, business.currency)}.`,
        "",
        "Thank you!",
      ].join("\n");
      await sendTelegramMessage(reqRow.telegram_chat_id, approvalMsg);
    }

    let thankYouSent = false;
    if (remainingBalance <= 0.01 && updatedLead) {
      const ty = await triggerFinalThankYouIfEligible({
        supabaseAdmin,
        business,
        lead: updatedLead as Lead,
        finalPaymentAmount: confirmedAmount,
        payments: (updatedPayments ?? []) as PaymentRecord[],
        installments: (updatedInstallments ?? []) as PaymentInstallment[],
      });
      thankYouSent = ty.sent;
    }

    return NextResponse.json({
      verification: updatedVerification,
      payment: updatedPayments?.[0] ?? null,
      lead: updatedLead,
      installments: updatedInstallments ?? [],
      thankYouSent,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process verification" },
      { status: 500 }
    );
  }
}
