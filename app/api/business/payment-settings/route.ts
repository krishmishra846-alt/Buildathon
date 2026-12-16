import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";

export async function GET() {
  const { business } = await getAuthenticatedBusiness();
  if (!business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("business_payment_settings")
    .select("*")
    .eq("business_id", business.id)
    .maybeSingle();

  let qrPreviewUrl: string | null = null;
  if (data?.upi_qr_path) {
    const supabaseAdmin = createAdminClient();
    const { data: signed } = await supabaseAdmin.storage
      .from("payment-qr-codes")
      .createSignedUrl(data.upi_qr_path, 300);
    qrPreviewUrl = signed?.signedUrl ?? null;
  }

  return NextResponse.json({ settings: data ?? null, qrPreviewUrl });
}

export async function PUT(request: Request) {
  const { business } = await getAuthenticatedBusiness();
  if (!business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const supabase = await createClient();

  const payload = {
    business_id: business.id,
    upi_enabled: Boolean(body.upi_enabled),
    upi_id: body.upi_id?.trim() || null,
    upi_payee_name: body.upi_payee_name?.trim() || null,
    upi_qr_path: body.upi_qr_path?.trim() || null,
    include_upi_in_reminders: body.include_upi_in_reminders ?? true,
    attach_upi_qr_in_reminders: body.attach_upi_qr_in_reminders ?? true,
    bank_enabled: Boolean(body.bank_enabled),
    bank_account_holder: body.bank_account_holder?.trim() || null,
    bank_name: body.bank_name?.trim() || null,
    bank_account_number: body.bank_account_number?.trim() || null,
    bank_ifsc_code: body.bank_ifsc_code?.trim().toUpperCase() || null,
    bank_branch: body.bank_branch?.trim() || null,
    bank_account_type: body.bank_account_type?.trim() || null,
    include_bank_in_reminders: body.include_bank_in_reminders ?? true,
    auto_reminders_enabled: body.auto_reminders_enabled ?? true,
    final_thank_you_enabled: body.final_thank_you_enabled ?? true,
    overdue_reminders_enabled: body.overdue_reminders_enabled ?? true,
    reminder_time: body.reminder_time?.trim() || "10:00",
    timezone: body.timezone?.trim() || "Asia/Kolkata",
  };

  const { data: saved, error } = await supabase
    .from("business_payment_settings")
    .upsert(payload, { onConflict: "business_id" })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ settings: saved });
}
