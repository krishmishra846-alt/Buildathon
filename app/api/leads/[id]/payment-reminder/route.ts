import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import {
  getDateInTimezone,
  sendPaymentReminderForLead,
} from "@/lib/payments/reminders";
import type {
  BusinessPaymentSettings,
  Lead,
  PaymentInstallment,
  PaymentRecord,
} from "@/types/database";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { business } = await getAuthenticatedBusiness();
    if (!business) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as { confirmResend?: boolean };
    const { id } = await context.params;
    const supabase = await createClient();
    const supabaseAdmin = createAdminClient();

    const [{ data: lead }, paymentsRes, installmentsRes, settingsRes] = await Promise.all([
      supabase
        .from("leads")
        .select("*")
        .eq("id", id)
        .eq("business_id", business.id)
        .single(),
      supabase.from("payments").select("*").eq("lead_id", id).eq("business_id", business.id),
      supabase
        .from("payment_installments")
        .select("*")
        .eq("lead_id", id)
        .eq("business_id", business.id)
        .order("installment_number", { ascending: true }),
      supabase
        .from("business_payment_settings")
        .select("*")
        .eq("business_id", business.id)
        .maybeSingle(),
    ]);

    if (!lead) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    const payments = (paymentsRes.error ? [] : paymentsRes.data ?? []) as PaymentRecord[];
    const installments = (
      installmentsRes.error ? [] : installmentsRes.data ?? []
    ) as PaymentInstallment[];
    const settings = (
      settingsRes.error ? null : settingsRes.data
    ) as BusinessPaymentSettings | null;

    const nextPending = installments.find((i) => i.status !== "paid") ?? null;
    const reminderDate = getDateInTimezone(new Date(), settings?.timezone || "Asia/Kolkata");

    const result = await sendPaymentReminderForLead({
      supabaseAdmin,
      business,
      lead: lead as Lead,
      installment: nextPending,
      reminderDate,
      reminderType: "manual",
      settings,
      payments,
      installments,
      senderSource: "manual",
      confirmResend: Boolean(body.confirmResend),
    });

    if (result.cooldownActive) {
      return NextResponse.json(
        {
          error: result.error,
          cooldownActive: true,
          retryAfterSeconds: result.retryAfterSeconds,
        },
        { status: 429 }
      );
    }

    await supabase.from("lead_activities").insert({
      business_id: business.id,
      lead_id: id,
      activity_type: "payment_reminder_sent",
      title: result.deliveredViaTelegram
        ? "Owner-approved payment reminder sent via Telegram"
        : "Owner-approved payment reminder generated",
      description: result.error || "Sent with configured payment options",
    });

    return NextResponse.json({
      reminderText: result.reminderText,
      deliveredViaTelegram: result.deliveredViaTelegram,
      error: result.error,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send payment reminder" },
      { status: 500 }
    );
  }
}
