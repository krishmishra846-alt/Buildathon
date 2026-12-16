import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { SettingsFormClient } from "@/components/settings/settings-form-client";
import { PaymentSettingsCard } from "@/components/settings/payment-settings-card";
import { OwnerBriefingCard } from "@/components/settings/owner-briefing-card";
import { JudgeDemoRestoreCard } from "@/components/settings/judge-demo-restore-card";
import type { BusinessPaymentSettings } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { business } = await getAuthenticatedBusiness();
  if (!business) return null;

  const supabase = await createClient();
  const [{ data: settingsData, error }, { data: ownerLink, error: linkErr }] = await Promise.all([
    supabase
      .from("business_payment_settings")
      .select("*")
      .eq("business_id", business.id)
      .maybeSingle(),
    supabase
      .from("owner_telegram_links")
      .select("*")
      .eq("business_id", business.id)
      .maybeSingle(),
  ]);

  const paymentSettings = (
    error ? null : settingsData
  ) as BusinessPaymentSettings | null;

  let qrUrl: string | null = null;
  if (paymentSettings?.upi_qr_path) {
    try {
      const supabaseAdmin = createAdminClient();
      const { data: signed } = await supabaseAdmin.storage
        .from("payment-qr-codes")
        .createSignedUrl(paymentSettings.upi_qr_path, 300);
      qrUrl = signed?.signedUrl ?? null;
    } catch {
      qrUrl = null;
    }
  }

  return (
    <div className="space-y-8">
      <SettingsFormClient business={business} />
      <div className="max-w-3xl">
        <OwnerBriefingCard initialLink={linkErr ? null : ownerLink ?? null} />
      </div>
      <div className="max-w-3xl">
        <PaymentSettingsCard
          business={business}
          initialSettings={paymentSettings}
          initialQrUrl={qrUrl}
        />
      </div>
      {business.is_demo && business.is_system_managed && (
        <div className="max-w-3xl">
          <JudgeDemoRestoreCard businessName={business.name} />
        </div>
      )}
    </div>
  );
}
