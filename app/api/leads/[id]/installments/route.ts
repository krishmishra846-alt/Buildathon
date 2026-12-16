import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { installmentPlanSchema } from "@/schemas";
import { calculateDealFinancials } from "@/lib/metrics/payments";
import type { Lead, PaymentInstallment, PaymentRecord } from "@/types/database";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { business } = await getAuthenticatedBusiness();
    if (!business) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const body = await request.json();
    const parsed = installmentPlanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid installment schedule" },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const [{ data: lead }, { data: payments }] = await Promise.all([
      supabase
        .from("leads")
        .select("*")
        .eq("id", id)
        .eq("business_id", business.id)
        .single(),
      supabase.from("payments").select("*").eq("lead_id", id).eq("business_id", business.id),
    ]);

    if (!lead) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    const financials = calculateDealFinancials(
      lead as Lead,
      (payments ?? []) as PaymentRecord[],
      []
    );

    const scheduleTotal = parsed.data.installments.reduce(
      (sum, item) => sum + item.amount_due,
      0
    );

    if (Math.abs(scheduleTotal - financials.finalDealValue) > 0.01) {
      return NextResponse.json(
        {
          error: `Total scheduled amount (${scheduleTotal}) must equal final agreed deal value (${financials.finalDealValue}).`,
        },
        { status: 400 }
      );
    }

    // Replace existing schedule for this lead
    await supabase
      .from("payment_installments")
      .delete()
      .eq("lead_id", id)
      .eq("business_id", business.id);

    // Re-apply already collected amount chronologically if payments were already recorded
    let remainingPaid = financials.amountCollected;
    const rowsToInsert = parsed.data.installments.map((item, idx) => {
      const applied = Math.min(item.amount_due, Math.max(remainingPaid, 0));
      remainingPaid -= applied;
      const isPaid = applied >= item.amount_due - 0.01;
      return {
        business_id: business.id,
        lead_id: id,
        installment_number: idx + 1,
        due_date: item.due_date,
        amount_due: item.amount_due,
        amount_paid: applied,
        status: isPaid ? "paid" : applied > 0 ? "partially_paid" : "pending",
        notes: item.notes || null,
        paid_at: isPaid ? new Date().toISOString() : null,
      };
    });

    const { data: created, error } = await supabase
      .from("payment_installments")
      .insert(rowsToInsert)
      .select("*")
      .order("installment_number", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await supabase.from("lead_activities").insert({
      business_id: business.id,
      lead_id: id,
      activity_type: "installment_plan_created",
      title: `Installment plan created (${rowsToInsert.length} installments)`,
      description: `Total scheduled: ${scheduleTotal}`,
    });

    return NextResponse.json(
      { installments: (created ?? []) as PaymentInstallment[] },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create installment plan" },
      { status: 500 }
    );
  }
}
