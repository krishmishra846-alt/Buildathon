"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  ImageIcon,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/input";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import type { PaymentMethod, PaymentVerificationRequest } from "@/types/database";

type FilterStatus = "pending_verification" | "approved" | "rejected";

export function VerificationQueueClient({
  initialVerifications,
  currency,
}: {
  initialVerifications: PaymentVerificationRequest[];
  currency: string;
}) {
  const [items, setItems] = useState<PaymentVerificationRequest[]>(initialVerifications);
  const [filter, setFilter] = useState<FilterStatus>("pending_verification");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Approve modal state
  const [approving, setApproving] = useState<PaymentVerificationRequest | null>(null);
  const [approveAmount, setApproveAmount] = useState("");
  const [approveMethod, setApproveMethod] = useState<PaymentMethod>("UPI");
  const [approveUtr, setApproveUtr] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Reject modal state
  const [rejecting, setRejecting] = useState<PaymentVerificationRequest | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const loadList = useCallback(async (statusVal: FilterStatus) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/payments/verifications?status=${encodeURIComponent(statusVal)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (res.ok && data.verifications) {
        setItems(data.verifications);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  function handleTabChange(nextFilter: FilterStatus) {
    setFilter(nextFilter);
    loadList(nextFilter);
  }

  async function handleApproveSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!approving) return;
    setSubmitting(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/leads/${approving.lead_id}/verifications/${approving.id}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "approve",
            amount: Number(approveAmount),
            payment_method: approveMethod,
            transaction_reference: approveUtr || undefined,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Approval failed");
        return;
      }
      setApproving(null);
      setNotice(
        data.thankYouSent
          ? "Payment approved, ledger updated, and Final Thank-You sent on Telegram!"
          : "Payment approved, ledger updated, and customer notified on Telegram."
      );
      await loadList(filter);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRejectSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rejecting || !rejectReason.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/leads/${rejecting.lead_id}/verifications/${rejecting.id}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "reject",
            rejection_reason: rejectReason.trim(),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Rejection failed");
        return;
      }
      setRejecting(null);
      setRejectReason("");
      setNotice("Payment submission rejected and customer notified on Telegram.");
      await loadList(filter);
    } finally {
      setSubmitting(false);
    }
  }

  const tabs: { key: FilterStatus; label: string }[] = [
    { key: "pending_verification", label: "Pending" },
    { key: "approved", label: "Approved" },
    { key: "rejected", label: "Rejected" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#101828] flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-[#14B8A6]" />
            Payment Verification Queue
          </h1>
          <p className="text-sm text-[#667085]">
            Review Telegram payment screenshots, verify UTRs, and approve or reject customer submissions.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={() => loadList(filter)} disabled={loading}>
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Refresh
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => handleTabChange(t.key)}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              filter === t.key
                ? "bg-[#101828] text-white"
                : "border border-[#E4E7EC] bg-white text-[#475467] hover:bg-[#F9FAFB]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {notice}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      {items.length === 0 ? (
        <Card className="p-10 text-center text-sm text-[#667085]">
          No {filter.replace("_", " ")} payment submissions right now.
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {items.map((item) => {
            const dealAmount = Number(
              item.lead?.final_deal_value ??
                item.lead?.quoted_amount ??
                item.lead?.estimated_value ??
                0
            );
            const evidenceList = item.evidence ?? [];

            return (
              <Card key={item.id} className="overflow-hidden">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link
                        href={`/app/leads/${item.lead_id}`}
                        className="text-base font-bold text-[#101828] hover:text-[#14B8A6] inline-flex items-center gap-1.5"
                      >
                        {item.lead?.full_name || "Customer"}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                      <p className="text-xs text-[#667085]">
                        {item.lead?.telegram_username
                          ? `@${item.lead.telegram_username}`
                          : item.telegram_user_id
                          ? `TG ID: ${item.telegram_user_id}`
                          : "Telegram"}{" "}
                        · {item.lead?.service_interest}
                      </p>
                    </div>
                    <Badge
                      variant={
                        item.status === "approved"
                          ? "success"
                          : item.status === "rejected"
                          ? "hot"
                          : "warm"
                      }
                    >
                      {item.status.replace("_", " ")}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F9FAFB] p-3.5 border border-[#E4E7EC] text-xs">
                    <div>
                      <p className="text-[#667085]">Claimed Payment</p>
                      <p className="font-bold text-[#101828] text-sm">
                        {item.claimed_amount
                          ? formatCurrency(item.claimed_amount, currency)
                          : "Not specified"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#667085]">Deal / Installment</p>
                      <p className="font-semibold text-[#101828]">
                        {formatCurrency(dealAmount, currency)}{" "}
                        {item.installment
                          ? `(#${item.installment.installment_number})`
                          : ""}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#667085]">UTR / Reference</p>
                      <p className="font-mono font-medium text-[#101828]">
                        {item.transaction_reference || "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#667085]">Method &amp; Time</p>
                      <p className="text-[#344054]">
                        {item.payment_method || "UPI"} · {formatDateTime(item.created_at)}
                      </p>
                    </div>
                  </div>

                  {item.rejection_reason && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                      Rejection Reason: {item.rejection_reason}
                    </div>
                  )}

                  {/* Signed-URL Screenshot Previews */}
                  {evidenceList.length > 0 ? (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[#344054] flex items-center gap-1.5">
                        <ImageIcon className="h-3.5 w-3.5 text-[#14B8A6]" />
                        Payment Evidence ({evidenceList.length})
                      </p>
                      <div className="flex flex-wrap gap-3">
                        {evidenceList.map((ev) =>
                          ev.signedUrl ? (
                            <a
                              key={ev.id}
                              href={ev.signedUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="group relative block overflow-hidden rounded-xl border border-[#E4E7EC]"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={ev.signedUrl}
                                alt={ev.original_filename}
                                className="h-36 w-auto object-cover"
                              />
                            </a>
                          ) : (
                            <span key={ev.id} className="text-xs text-[#667085]">
                              {ev.original_filename} (signed URL unavailable)
                            </span>
                          )
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-[#667085]">No screenshot file attached.</p>
                  )}

                  {item.status === "pending_verification" && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setApproving(item);
                          setApproveAmount(
                            String(
                              item.claimed_amount ??
                                (item.installment
                                  ? Math.max(
                                      item.installment.amount_due -
                                        item.installment.amount_paid,
                                      0
                                    )
                                  : dealAmount)
                            )
                          );
                          setApproveMethod(item.payment_method ?? "UPI");
                          setApproveUtr(item.transaction_reference ?? "");
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        APPROVE PAYMENT
                      </Button>

                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          setRejecting(item);
                          setRejectReason("");
                        }}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        REJECT PAYMENT
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Approve Modal */}
      {approving && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/45 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#101828]">Approve Customer Payment</h3>
              <button type="button" onClick={() => setApproving(null)}>
                <X className="h-4 w-4 text-[#667085]" />
              </button>
            </div>
            <form onSubmit={handleApproveSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">
                  Confirmed Amount ({currency})
                </label>
                <Input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={approveAmount}
                  onChange={(e) => setApproveAmount(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Method</label>
                <Select
                  value={approveMethod}
                  onChange={(e) => setApproveMethod(e.target.value as PaymentMethod)}
                >
                  <option value="UPI">UPI</option>
                  <option value="Bank transfer">Bank transfer</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                  <option value="Other">Other</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">
                  UTR / Transaction Reference
                </label>
                <Input
                  value={approveUtr}
                  onChange={(e) => setApproveUtr(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setApproving(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={submitting}>
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    "Confirm Approval"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/45 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#101828]">Reject Payment Submission</h3>
              <button type="button" onClick={() => setRejecting(null)}>
                <X className="h-4 w-4 text-[#667085]" />
              </button>
            </div>
            <form onSubmit={handleRejectSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">
                  Rejection Reason * (sent to customer on Telegram)
                </label>
                <Textarea
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. UTR not found in bank statement, or screenshot amount mismatch"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setRejecting(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="danger" size="sm" disabled={submitting || !rejectReason.trim()}>
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    "Confirm Rejection"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
