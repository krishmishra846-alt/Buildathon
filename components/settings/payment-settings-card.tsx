"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, CreditCard, Loader2, QrCode, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import type { Business, BusinessPaymentSettings } from "@/types/database";

export function PaymentSettingsCard({
  business,
  initialSettings,
  initialQrUrl,
}: {
  business: Business;
  initialSettings: BusinessPaymentSettings | null;
  initialQrUrl: string | null;
}) {
  const [form, setForm] = useState({
    upi_enabled: initialSettings?.upi_enabled ?? false,
    upi_id: initialSettings?.upi_id ?? "",
    upi_payee_name: initialSettings?.upi_payee_name ?? "",
    upi_qr_path: initialSettings?.upi_qr_path ?? "",
    include_upi_in_reminders: initialSettings?.include_upi_in_reminders ?? true,
    attach_upi_qr_in_reminders: initialSettings?.attach_upi_qr_in_reminders ?? true,
    bank_enabled: initialSettings?.bank_enabled ?? false,
    bank_account_holder: initialSettings?.bank_account_holder ?? "",
    bank_name: initialSettings?.bank_name ?? "",
    bank_account_number: initialSettings?.bank_account_number ?? "",
    bank_ifsc_code: initialSettings?.bank_ifsc_code ?? "",
    bank_branch: initialSettings?.bank_branch ?? "",
    bank_account_type: initialSettings?.bank_account_type ?? "",
    include_bank_in_reminders: initialSettings?.include_bank_in_reminders ?? true,
    auto_reminders_enabled: initialSettings?.auto_reminders_enabled ?? true,
    final_thank_you_enabled: initialSettings?.final_thank_you_enabled ?? true,
    overdue_reminders_enabled: initialSettings?.overdue_reminders_enabled ?? true,
    reminder_time: initialSettings?.reminder_time ?? "10:00",
    timezone: initialSettings?.timezone ?? "Asia/Kolkata",
  });

  const [qrPreviewUrl, setQrPreviewUrl] = useState<string | null>(initialQrUrl);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const livePreviewText = useMemo(() => {
    const lines = [
      "Hi Customer!",
      "",
      `This is a payment reminder from ${business.name} regarding your ${
        business.services[0] || "Service"
      }.`,
      "",
      `Agreed Deal: ${business.currency} 24,000`,
      `Received: ${business.currency} 5,000`,
      `Remaining Balance: ${business.currency} 19,000`,
      "",
      `Next Installment (#2): ${business.currency} 5,000`,
      "Due Date: 27 January 2027",
    ];

    const showUpi = form.upi_enabled && form.include_upi_in_reminders && form.upi_id.trim();
    const showBank =
      form.bank_enabled &&
      form.include_bank_in_reminders &&
      form.bank_account_number.trim() &&
      form.bank_ifsc_code.trim();

    if (showUpi || showBank) lines.push("", "Payment Options:");
    if (showUpi) {
      lines.push("", `UPI ID: ${form.upi_id.trim()}`);
      if (form.upi_payee_name.trim()) lines.push(`Payee Name: ${form.upi_payee_name.trim()}`);
      if (form.attach_upi_qr_in_reminders && form.upi_qr_path) {
        lines.push("UPI QR: [Private QR image attached]");
      }
    }
    if (showBank) {
      lines.push("", "Bank Details:");
      if (form.bank_account_holder.trim()) {
        lines.push(`Account Holder: ${form.bank_account_holder.trim()}`);
      }
      if (form.bank_name.trim()) lines.push(`Bank: ${form.bank_name.trim()}`);
      lines.push(`Account Number: ${form.bank_account_number.trim()}`);
      lines.push(`IFSC: ${form.bank_ifsc_code.trim().toUpperCase()}`);
      if (form.bank_branch.trim()) lines.push(`Branch: ${form.bank_branch.trim()}`);
    }

    lines.push(
      "",
      'Please tap "I\'ve Paid" below and share your payment confirmation / UTR after completing the transaction.',
      "",
      "Thank you!"
    );
    return lines.join("\n");
  }, [business, form]);

  async function handleQrUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQr(true);
    setErrorMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/business/payment-settings/qr", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to upload QR image");
        return;
      }
      setForm((prev) => ({ ...prev, upi_qr_path: data.upi_qr_path, upi_enabled: true }));
      setQrPreviewUrl(data.qrPreviewUrl);
      setSavedMsg("QR uploaded to private storage. Click Save Payment Settings to persist.");
    } finally {
      setUploadingQr(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/business/payment-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to save payment settings");
        return;
      }
      setSavedMsg("Payment & banking settings saved securely.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CreditCard className="h-5 w-5 text-[#14B8A6]" />
          Payment &amp; Banking Details
        </CardTitle>
        <CardDescription>
          Configure UPI, Bank Transfer, QR code (stored in private Supabase Storage), and automated Telegram payment reminders.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {savedMsg && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {savedMsg}
          </div>
        )}
        {errorMsg && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-6">
          {/* UPI Section */}
          <div className="rounded-xl border border-[#E4E7EC] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#101828]">UPI Details</h3>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#344054] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.upi_enabled}
                  onChange={(e) => setForm({ ...form, upi_enabled: e.target.checked })}
                />
                Enable UPI
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">UPI ID / VPA</label>
                <Input
                  value={form.upi_id}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      upi_id: e.target.value,
                      upi_enabled: e.target.value.trim().length > 0 ? true : form.upi_enabled,
                    })
                  }
                  placeholder="yourbusiness@upi"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Payee Name</label>
                <Input
                  value={form.upi_payee_name}
                  onChange={(e) => setForm({ ...form, upi_payee_name: e.target.value })}
                  placeholder={business.name}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="inline-flex items-center gap-2 rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer">
                {uploadingQr ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                {form.upi_qr_path ? "Replace UPI QR Image" : "Upload UPI QR Image"}
                <input type="file" accept="image/*" className="hidden" onChange={handleQrUpload} />
              </label>

              {qrPreviewUrl && (
                <a
                  href={qrPreviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#14B8A6] hover:underline"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  Preview Private QR
                </a>
              )}
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-[#475467]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.include_upi_in_reminders}
                  onChange={(e) =>
                    setForm({ ...form, include_upi_in_reminders: e.target.checked })
                  }
                />
                Include UPI details in reminders
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.attach_upi_qr_in_reminders}
                  onChange={(e) =>
                    setForm({ ...form, attach_upi_qr_in_reminders: e.target.checked })
                  }
                />
                Attach UPI QR photo in Telegram
              </label>
            </div>
          </div>

          {/* Bank Transfer Section */}
          <div className="rounded-xl border border-[#E4E7EC] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#101828]">Bank Transfer Details</h3>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#344054] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.bank_enabled}
                  onChange={(e) => setForm({ ...form, bank_enabled: e.target.checked })}
                />
                Enable Bank Transfer
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">
                  Account Holder Name
                </label>
                <Input
                  value={form.bank_account_holder}
                  onChange={(e) => setForm({ ...form, bank_account_holder: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Bank Name</label>
                <Input
                  value={form.bank_name}
                  onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">
                  Account Number
                </label>
                <Input
                  value={form.bank_account_number}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      bank_account_number: e.target.value,
                      bank_enabled:
                        e.target.value.trim().length > 0 ? true : form.bank_enabled,
                    })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">IFSC Code</label>
                <Input
                  value={form.bank_ifsc_code}
                  onChange={(e) => setForm({ ...form, bank_ifsc_code: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Branch Name</label>
                <Input
                  value={form.bank_branch}
                  onChange={(e) => setForm({ ...form, bank_branch: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">
                  Account Type (optional)
                </label>
                <Input
                  value={form.bank_account_type}
                  onChange={(e) => setForm({ ...form, bank_account_type: e.target.value })}
                  placeholder="Current / Savings"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[#475467] cursor-pointer">
              <input
                type="checkbox"
                checked={form.include_bank_in_reminders}
                onChange={(e) =>
                  setForm({ ...form, include_bank_in_reminders: e.target.checked })
                }
              />
              Include bank details in payment reminders
            </label>
          </div>

          {/* Notification Preferences */}
          <div className="rounded-xl border border-[#E4E7EC] p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#101828]">
              Payment Notification Preferences
            </h3>
            <p className="text-xs text-[#667085]">
              Automated daily reminders execute via Vercel Cron at <strong>10:00 AM IST (Asia/Kolkata, 04:30 UTC)</strong>.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">
                  Daily Reminder Time
                </label>
                <Input
                  type="time"
                  value={form.reminder_time}
                  onChange={(e) => setForm({ ...form, reminder_time: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">
                  Business Timezone
                </label>
                <Select
                  value={form.timezone}
                  onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                >
                  <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                  <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                  <option value="UTC">UTC</option>
                  <option value="America/New_York">America/New_York</option>
                </Select>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 text-xs text-[#475467]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.auto_reminders_enabled}
                  onChange={(e) =>
                    setForm({ ...form, auto_reminders_enabled: e.target.checked })
                  }
                />
                Enable automatic Telegram reminders (D-4 to D0)
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.overdue_reminders_enabled}
                  onChange={(e) =>
                    setForm({ ...form, overdue_reminders_enabled: e.target.checked })
                  }
                />
                Enable overdue payment reminders
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.final_thank_you_enabled}
                  onChange={(e) =>
                    setForm({ ...form, final_thank_you_enabled: e.target.checked })
                  }
                />
                Enable final payment thank-you message
              </label>
            </div>
          </div>

          {/* Live Reminder Preview */}
          <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-4">
            <p className="text-xs font-semibold text-teal-900 mb-2">
              Live Payment Reminder Preview
            </p>
            <pre className="whitespace-pre-wrap font-sans text-xs text-[#344054] bg-white rounded-lg p-3.5 border border-[#E4E7EC]">
              {livePreviewText}
            </pre>
          </div>

          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving Payment Settings...
              </>
            ) : (
              "Save Payment & Banking Settings"
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
