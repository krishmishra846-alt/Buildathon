import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { editDealSchema } from "@/schemas";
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
    const parsed = editDealSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid deal amounts" },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("leads")
      .select("*")
      .eq("id", id)
      .eq("business_id", business.id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    const initialEstimated =
      parsed.data.initial_estimated_value ??
      existing.initial_estimated_value ??
      existing.estimated_value ??
      0;
    const quotedAmount = parsed.data.quoted_amount;
    const finalDealValue = parsed.data.final_deal_value;
    const discountAmount = Math.max(quotedAmount - finalDealValue, 0);

    const [{ data: payments }, { data: installments }] = await Promise.all([
      supabase.from("payments").select("*").eq("lead_id", id).eq("business_id", business.id),
      supabase
        .from("payment_installments")
        .select("*")
        .eq("lead_id", id)
        .eq("business_id", business.id),
    ]);

    const financials = calculateDealFinancials(
      {
        ...(existing as Lead),
        initial_estimated_value: initialEstimated,
        quoted_amount: quotedAmount,
        final_deal_value: finalDealValue,
        discount_reason: parsed.data.discount_reason ?? null,
      },
      (payments ?? []) as PaymentRecord[],
      (installments ?? []) as PaymentInstallment[]
    );

    const { data: updated, error } = await supabase
      .from("leads")
      .update({
        initial_estimated_value: initialEstimated,
        quoted_amount: quotedAmount,
        final_deal_value: finalDealValue,
        discount_amount: discountAmount,
        discount_reason: parsed.data.discount_reason || null,
        estimated_value: finalDealValue,
        payment_status: financials.derivedPaymentStatus,
      })
      .eq("id", id)
      .eq("business_id", business.id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await supabase.from("lead_activities").insert({
      business_id: business.id,
      lead_id: id,
      activity_type: "deal_amount_updated",
      title: "Deal amount updated",
      description: `Quoted: ${quotedAmount}, Final Agreed: ${finalDealValue}, Discount: ${discountAmount}${
        parsed.data.discount_reason ? ` (${parsed.data.discount_reason})` : ""
      }`,
    });

    return NextResponse.json({ lead: updated, financials });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update deal amounts" },
      { status: 500 }
    );
  }
}
