import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { recordPaymentSchema } from "@/schemas";
import { calculateDealFinancials } from "@/lib/metrics/payments";
import { triggerFinalThankYouIfEligible } from "@/lib/payments/reminders";
import type { Lead, PaymentInstallment, PaymentRecord } from "@/types/database";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user, business } = await getAuthenticatedBusiness();
    if (!user || !business) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const body = await request.json();
    const parsed = recordPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid payment input" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const supabase = await createClient();

    const [{ data: lead }, { data: existingPayments }, { data: existingInstallments }] =
      await Promise.all([
        supabase
          .from("leads")
          .select("*")
          .eq("id", id)
          .eq("business_id", business.id)
          .single(),
        supabase
          .from("payments")
          .select("*")
          .eq("lead_id", id)
          .eq("business_id", business.id),
        supabase
          .from("payment_installments")
          .select("*")
          .eq("lead_id", id)
          .eq("business_id", business.id)
          .order("installment_number", { ascending: true }),
      ]);

    if (!lead) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    const payments = (existingPayments ?? []) as PaymentRecord[];
    const installments = (existingInstallments ?? []) as PaymentInstallment[];
    const currentFinancials = calculateDealFinancials(lead as Lead, payments, installments);

    // Prevent overpayment for paid/partially_paid entries
    if (
      (input.status === "paid" || input.status === "partially_paid") &&
      currentFinancials.finalDealValue > 0 &&
      input.amount > currentFinancials.outstandingBalance + 0.01
    ) {
      return NextResponse.json(
        {
          error: `Overpayment prevented: amount (${input.amount}) exceeds remaining balance (${currentFinancials.outstandingBalance}).`,
        },
        { status: 400 }
      );
    }

    // Prevent refund exceeding collected amount
    if (
      input.status === "refunded" &&
      input.amount > currentFinancials.amountCollected + 0.01
    ) {
      return NextResponse.json(
        {
          error: `Refund amount (${input.amount}) cannot exceed total amount collected (${currentFinancials.amountCollected}).`,
        },
        { status: 400 }
      );
    }

    const txRef = input.transaction_reference?.trim() || null;
    if (txRef) {
      const { data: dup } = await supabase
        .from("payments")
        .select("id")
        .eq("business_id", business.id)
        .eq("transaction_reference", txRef)
        .limit(1)
        .maybeSingle();

      if (dup) {
        return NextResponse.json(
          { error: `Duplicate transaction reference "${txRef}" already exists.` },
          { status: 409 }
        );
      }
    }

    const { data: createdPayment, error: insertError } = await supabase
      .from("payments")
      .insert({
        business_id: business.id,
        lead_id: id,
        installment_id: input.installment_id || null,
        amount: input.amount,
        payment_method: input.payment_method,
        payment_date: input.payment_date
          ? new Date(input.payment_date).toISOString()
          : new Date().toISOString(),
        transaction_reference: txRef,
        status: input.status,
        notes: input.notes || null,
        created_by: user.id,
      })
      .select("*")
      .single();

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    // Allocate paid/partially_paid amounts to installments without double-counting
    const updatedInstallments = [...installments];
    if (
      (input.status === "paid" || input.status === "partially_paid") &&
      updatedInstallments.length > 0
    ) {
      let remainingToAllocate = input.amount;

      // Prioritize specific installment if selected, then earliest unpaid installments
      const orderedTargets = input.installment_id
        ? [
            ...updatedInstallments.filter((i) => i.id === input.installment_id),
            ...updatedInstallments.filter((i) => i.id !== input.installment_id),
          ]
        : updatedInstallments;

      for (const inst of orderedTargets) {
        if (remainingToAllocate <= 0) break;
        const unpaid = Math.max(
          (Number(inst.amount_due) || 0) - (Number(inst.amount_paid) || 0),
          0
        );
        if (unpaid <= 0) continue;

        const applied = Math.min(unpaid, remainingToAllocate);
        const newPaid = Number(inst.amount_paid || 0) + applied;
        const isFullyPaid = newPaid >= Number(inst.amount_due) - 0.01;
        const newStatus = isFullyPaid ? "paid" : "partially_paid";

        await supabase
          .from("payment_installments")
          .update({
            amount_paid: newPaid,
            status: newStatus,
            paid_at: isFullyPaid ? new Date().toISOString() : null,
          })
          .eq("id", inst.id);

        inst.amount_paid = newPaid;
        inst.status = newStatus;
        remainingToAllocate -= applied;
      }
    }

    const updatedPayments = [createdPayment as PaymentRecord, ...payments];
    const nextFinancials = calculateDealFinancials(
      lead as Lead,
      updatedPayments,
      updatedInstallments
    );

    const { data: updatedLead } = await supabase
      .from("leads")
      .update({
        payment_status: nextFinancials.derivedPaymentStatus,
      })
      .eq("id", id)
      .eq("business_id", business.id)
      .select("*")
      .single();

    await supabase.from("payment_audit_logs").insert({
      business_id: business.id,
      lead_id: id,
      payment_id: createdPayment.id,
      event_type: "payment_record_created",
      actor_type: "owner",
      actor_id: user.id,
      details: {
        amount: input.amount,
        payment_method: input.payment_method,
        status: input.status,
        transaction_reference: txRef,
        remaining_balance: nextFinancials.outstandingBalance,
      },
    });

    await supabase.from("lead_activities").insert({
      business_id: business.id,
      lead_id: id,
      activity_type: input.status === "refunded" ? "payment_refunded" : "payment_recorded",
      title:
        input.status === "refunded"
          ? `Refund recorded: ${input.amount} (${input.payment_method})`
          : `Payment recorded: ${input.amount} (${input.payment_method})`,
      description: `${txRef ? `Ref: ${txRef} · ` : ""}Remaining balance: ${
        nextFinancials.outstandingBalance
      }`,
    });

    let thankYouSent = false;
    if (
      (input.status === "paid" || input.status === "partially_paid") &&
      nextFinancials.outstandingBalance === 0 &&
      updatedLead
    ) {
      const ty = await triggerFinalThankYouIfEligible({
        supabaseAdmin: createAdminClient(),
        business,
        lead: updatedLead as Lead,
        finalPaymentAmount: input.amount,
        payments: updatedPayments,
        installments: updatedInstallments,
      });
      thankYouSent = ty.sent;
    }

    return NextResponse.json(
      {
        payment: createdPayment,
        lead: updatedLead,
        installments: updatedInstallments,
        financials: nextFinancials,
        thankYouSent,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to record payment" },
      { status: 500 }
    );
  }
}
