import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";

const correctMethodSchema = z.object({
  new_method: z.enum(["Cash", "UPI", "Bank transfer", "Card", "Other"]),
  clear_transaction_reference: z.boolean().default(false),
  reason: z.string().trim().min(3, "Correction reason is required"),
  owner_confirmed: z.literal(true, {
    error: "Explicit owner confirmation is required.",
  }),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; paymentId: string }> }
) {
  try {
    const { user, business } = await getAuthenticatedBusiness();
    if (!user || !business) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id: leadId, paymentId } = await context.params;
    const body = await request.json();
    const parsed = correctMethodSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid correction request" },
        { status: 400 }
      );
    }

    const { new_method, clear_transaction_reference, reason } = parsed.data;
    const supabase = await createClient();
    const supabaseAdmin = createAdminClient();

    // Verify payment belongs to this lead and this business
    const { data: existing } = await supabase
      .from("payments")
      .select("*")
      .eq("id", paymentId)
      .eq("lead_id", leadId)
      .eq("business_id", business.id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: "Payment record not found" }, { status: 404 });
    }

    if (
      existing.payment_method === new_method &&
      (!clear_transaction_reference || !existing.transaction_reference)
    ) {
      return NextResponse.json(
        { error: `Payment method is already ${new_method}.` },
        { status: 409 }
      );
    }

    // Try atomic RPC first; if migration 0007 isn't applied yet, execute safely via admin client
    const { error: rpcError } = await supabaseAdmin.rpc("correct_payment_method", {
      p_payment_id: paymentId,
      p_business_id: business.id,
      p_owner_id: user.id,
      p_new_method: new_method,
      p_clear_tx_ref: clear_transaction_reference,
      p_reason: reason,
    });

    if (rpcError) {
      if (
        rpcError.message.includes("already") ||
        rpcError.message.includes("Unauthorized")
      ) {
        return NextResponse.json({ error: rpcError.message }, { status: 409 });
      }

      // Fallback when RPC is not yet created in Postgres
      const nextTxRef = clear_transaction_reference ? null : existing.transaction_reference;
      const { error: updErr } = await supabaseAdmin
        .from("payments")
        .update({
          payment_method: new_method,
          transaction_reference: nextTxRef,
        })
        .eq("id", paymentId)
        .eq("business_id", business.id);

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 500 });
      }

      const auditDetails = {
        payment_id: paymentId,
        old_payment_method: existing.payment_method,
        new_payment_method: new_method,
        original_transaction_reference: existing.transaction_reference,
        transaction_reference_cleared: clear_transaction_reference,
        correction_reason: reason,
        owner_id: user.id,
        timestamp: new Date().toISOString(),
      };

      const { error: auditErr } = await supabaseAdmin.from("payment_audit_logs").insert({
        business_id: business.id,
        lead_id: leadId,
        payment_id: paymentId,
        event_type: "payment_method_corrected",
        actor_type: "owner",
        actor_id: user.id,
        details: auditDetails,
      });

      if (auditErr) {
        // Fallback if payment_audit_logs constraint hasn't been updated to include payment_method_corrected
        await supabaseAdmin.from("payment_audit_logs").insert({
          business_id: business.id,
          lead_id: leadId,
          payment_id: paymentId,
          event_type: "amount_corrected",
          actor_type: "owner",
          actor_id: user.id,
          details: auditDetails,
        });
      }
    }

    await supabase.from("lead_activities").insert({
      business_id: business.id,
      lead_id: leadId,
      activity_type: "payment_method_corrected",
      title: `Payment method corrected: ${existing.payment_method} → ${new_method}`,
      description: `${reason}${
        clear_transaction_reference && existing.transaction_reference
          ? ` (cleared ref: ${existing.transaction_reference})`
          : ""
      }`,
    });

    const [{ data: updatedPayment }, { data: auditLogs }] = await Promise.all([
      supabase.from("payments").select("*").eq("id", paymentId).single(),
      supabase
        .from("payment_audit_logs")
        .select("*")
        .eq("lead_id", leadId)
        .eq("business_id", business.id)
        .order("created_at", { ascending: false }),
    ]);

    return NextResponse.json({
      payment: updatedPayment,
      auditLogs: auditLogs ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to correct payment method" },
      { status: 500 }
    );
  }
}
