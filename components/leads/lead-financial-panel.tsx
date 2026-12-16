"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  History,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/input";
import { calculateDealFinancials, formatPaymentStatusLabel } from "@/lib/metrics/payments";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import type {
  BusinessPaymentSettings,
  DealThankYouLog,
  Lead,
  PaymentAuditLog,
  PaymentInstallment,
  PaymentMethod,
  PaymentRecord,
  PaymentReminderLog,
  PaymentVerificationRequest,
} from "@/types/database";

export function LeadFinancialPanel({
  lead,
  currency,
  businessName = "LeadPulse Business",
  initialPayments,
  initialInstallments,
  initialReminderLogs = [],
  initialVerifications = [],
  thankYouLog = null,
  paymentSettings = null,
  initialAuditLogs = [],
  onLeadUpdated,
}: {
  lead: Lead;
  currency: string;
  businessName?: string;
  initialPayments: PaymentRecord[];
  initialInstallments: PaymentInstallment[];
  initialReminderLogs?: PaymentReminderLog[];
  initialVerifications?: PaymentVerificationRequest[];
  thankYouLog?: DealThankYouLog | null;
  paymentSettings?: BusinessPaymentSettings | null;
  initialAuditLogs?: PaymentAuditLog[];
  onLeadUpdated: (updated: Lead) => void;
}) {
  const router = useRouter();
  const [payments, setPayments] = useState<PaymentRecord[]>(initialPayments);
  const [installments, setInstallments] = useState<PaymentInstallment[]>(initialInstallments);
  const [reminderLogs] = useState<PaymentReminderLog[]>(initialReminderLogs);
  const [verifications, setVerifications] =
    useState<PaymentVerificationRequest[]>(initialVerifications);
  const [auditLogs, setAuditLogs] = useState<PaymentAuditLog[]>(initialAuditLogs);
  const [showHistory, setShowHistory] = useState(true);
  const [showReminders, setShowReminders] = useState(false);
  const [verifyingReq, setVerifyingReq] = useState<PaymentVerificationRequest | null>(null);
  const [verifyAmount, setVerifyAmount] = useState("");
  const [verifyMethod, setVerifyMethod] = useState<PaymentMethod>("UPI");
  const [correctingPayment, setCorrectingPayment] = useState<PaymentRecord | null>(null);
  const [correctMethodVal, setCorrectMethodVal] = useState<PaymentMethod>("Cash");
  const [clearTxRef, setClearTxRef] = useState(true);
  const [correctReason, setCorrectReason] = useState(
    "Owner confirmed that the first installment was received in cash."
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modals
  const [showEditDeal, setShowEditDeal] = useState(false);
  const [showRecordPayment, setShowRecordPayment] = useState(false);
  const [showInstallmentsModal, setShowInstallmentsModal] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const financials = useMemo(
    () => calculateDealFinancials(lead, payments, installments),
    [lead, payments, installments]
  );

  // Edit Deal Form State
  const [dealForm, setDealForm] = useState({
    initial_estimated_value: String(financials.initialEstimatedValue),
    quoted_amount: String(financials.quotedAmount),
    final_deal_value: String(financials.finalDealValue),
    discount_reason: financials.discountReason ?? "",
  });

  // Record Payment Form State
  const [paymentForm, setPaymentForm] = useState({
    amount: String(financials.outstandingBalance > 0 ? financials.outstandingBalance : ""),
    payment_method: "UPI" as PaymentMethod,
    payment_date: new Date().toISOString().slice(0, 10),
    transaction_reference: "",
    status: "paid" as "paid" | "partially_paid" | "pending" | "failed" | "refunded",
    installment_id: "",
    notes: "",
  });

  // Installment Plan Form State
  const [planRows, setPlanRows] = useState<
    { due_date: string; amount_due: string; notes: string }[]
  >(() => {
    if (installments.length > 0) {
      return installments.map((i) => ({
        due_date: i.due_date,
        amount_due: String(i.amount_due),
        notes: i.notes ?? "",
      }));
    }
    const third = Math.floor(financials.finalDealValue / 3);
    const rem = financials.finalDealValue - third * 2;
    const d1 = new Date();
    const d2 = new Date(Date.now() + 7 * 86400000);
    const d3 = new Date(Date.now() + 14 * 86400000);
    return [
      { due_date: d1.toISOString().slice(0, 10), amount_due: String(third), notes: "Advance" },
      { due_date: d2.toISOString().slice(0, 10), amount_due: String(third), notes: "Installation" },
      { due_date: d3.toISOString().slice(0, 10), amount_due: String(rem), notes: "Completion" },
    ];
  });

  const planTotal = useMemo(
    () => planRows.reduce((s, r) => s + (Number(r.amount_due) || 0), 0),
    [planRows]
  );

  async function handleSaveDeal(e: React.FormEvent) {
    e.preventDefault();
    setBusy("deal");
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/leads/${lead.id}/deal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          initial_estimated_value: Number(dealForm.initial_estimated_value) || 0,
          quoted_amount: Number(dealForm.quoted_amount) || 0,
          final_deal_value: Number(dealForm.final_deal_value) || 0,
          discount_reason: dealForm.discount_reason || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to update deal amounts");
        return;
      }
      if (data.lead) onLeadUpdated(data.lead);
      setShowEditDeal(false);
      setNotice("Deal negotiation amounts updated.");
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    setBusy("payment");
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/leads/${lead.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(paymentForm.amount),
          payment_method: paymentForm.payment_method,
          payment_date: paymentForm.payment_date,
          transaction_reference: paymentForm.transaction_reference || null,
          status: paymentForm.status,
          installment_id: paymentForm.installment_id || null,
          notes: paymentForm.notes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to record payment");
        return;
      }
      if (data.payment) setPayments((prev) => [data.payment, ...prev]);
      if (data.installments) setInstallments(data.installments);
      if (data.lead) onLeadUpdated(data.lead);
      setShowRecordPayment(false);
      setPaymentForm((prev) => ({ ...prev, transaction_reference: "", notes: "" }));
      setNotice("Payment recorded in immutable ledger.");
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function handleCreateInstallments(e: React.FormEvent) {
    e.preventDefault();
    setBusy("installments");
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/leads/${lead.id}/installments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          installments: planRows.map((r, i) => ({
            installment_number: i + 1,
            due_date: r.due_date,
            amount_due: Number(r.amount_due) || 0,
            notes: r.notes || null,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to save installment schedule");
        return;
      }
      if (data.installments) setInstallments(data.installments);
      setShowInstallmentsModal(false);
      setNotice("Custom installment schedule saved.");
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function handleSendReminder(confirmResend = false) {
    setBusy("reminder");
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/leads/${lead.id}/payment-reminder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmResend }),
      });
      const data = await res.json();
      if (res.status === 429 && data.cooldownActive) {
        const confirmed = window.confirm(
          `${data.error}\n\nClick OK to resend immediately.`
        );
        if (confirmed) {
          await handleSendReminder(true);
        }
        return;
      }
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to send reminder");
        return;
      }
      setNotice(
        data.deliveredViaTelegram
          ? "Owner-approved payment reminder sent to customer on Telegram."
          : "Payment reminder generated and logged (no linked Telegram chat found)."
      );
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function handleMarkFullyPaid() {
    if (financials.outstandingBalance > 0 || financials.finalDealValue <= 0) return;
    setBusy("markPaid");
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payment_status: "paid",
          noteText: `Verified fully paid (${formatCurrency(financials.amountCollected, currency)})`,
        }),
      });
      const data = await res.json();
      if (res.ok && data.lead) {
        onLeadUpdated(data.lead);
        setNotice("Verified: Deal marked as Fully Paid.");
        router.refresh();
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleReviewVerification(
    reqItem: PaymentVerificationRequest,
    action: "verify" | "reject"
  ) {
    setBusy(`verify-${reqItem.id}`);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/leads/${lead.id}/verifications/${reqItem.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          amount: action === "verify" ? Number(verifyAmount) : undefined,
          payment_method: verifyMethod,
          transaction_reference: reqItem.transaction_reference ?? undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to review customer payment");
        return;
      }
      if (data.verification) {
        setVerifications((prev) =>
          prev.map((v) => (v.id === reqItem.id ? data.verification : v))
        );
      }
      if (data.payment) setPayments((prev) => [data.payment, ...prev]);
      if (data.installments) setInstallments(data.installments);
      if (data.lead) onLeadUpdated(data.lead);
      setVerifyingReq(null);
      setNotice(
        action === "verify"
          ? data.thankYouSent
            ? "Customer payment verified & Final Thank-You sent on Telegram!"
            : "Customer payment verified and recorded in ledger."
          : "Customer payment submission rejected."
      );
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function handleCorrectMethodSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!correctingPayment) return;
    setBusy("correctMethod");
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/leads/${lead.id}/payments/${correctingPayment.id}/correct-method`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            new_method: correctMethodVal,
            clear_transaction_reference: clearTxRef,
            reason: correctReason.trim(),
            owner_confirmed: true,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to correct payment method");
        return;
      }
      if (data.payment) {
        setPayments((prev) =>
          prev.map((p) => (p.id === data.payment.id ? data.payment : p))
        );
      }
      if (data.auditLogs) {
        setAuditLogs(data.auditLogs);
      }
      setCorrectingPayment(null);
      setNotice(
        `Payment method corrected to ${correctMethodVal} with immutable audit log.`
      );
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  function handleDownloadReceipt() {
    const lines = [
      `PAYMENT RECEIPT — ${businessName}`,
      `========================================`,
      `Customer: ${lead.full_name}`,
      `Service: ${lead.service_interest}`,
      `Agreed Deal Value: ${formatCurrency(financials.finalDealValue, currency)}`,
      `Discount Given: ${formatCurrency(financials.discountAmount, currency)}`,
      `Total Received: ${formatCurrency(financials.amountCollected, currency)}`,
      `Remaining Balance: ${formatCurrency(financials.outstandingBalance, currency)}`,
      `Payment Status: ${financials.derivedPaymentStatus.toUpperCase()}`,
      ``,
      `Verified Transactions:`,
      ...payments.map(
        (p) =>
          `- ${formatDateTime(p.payment_date)} | ${formatCurrency(p.amount, currency)} | ${
            p.payment_method
          } | ${p.status} | Ref: ${p.transaction_reference || "N/A"}`
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `receipt-${lead.full_name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const nextInstallment = installments.find((i) => i.status !== "paid") ?? null;
  const sentReminders = reminderLogs.filter((r) => r.status === "sent");
  const lastSentReminder = sentReminders[0] ?? null;
  const nextScheduledReminderDate = nextInstallment
    ? new Date(Date.parse(`${nextInstallment.due_date}T00:00:00Z`) - 4 * 86400000)
        .toISOString()
        .slice(0, 10)
    : null;

  return (
    <Card className="border-teal-200/80">
      <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-[#14B8A6]" />
            Deal Negotiation &amp; Payment Management
          </CardTitle>
          <CardDescription>
            Track quoted vs. negotiated deal amounts, discounts, installments, and verified payments.
          </CardDescription>
        </div>
        <Badge
          variant={
            financials.derivedPaymentStatus === "paid"
              ? "success"
              : financials.derivedPaymentStatus === "overdue"
              ? "hot"
              : financials.derivedPaymentStatus === "partially_paid"
              ? "warm"
              : "default"
          }
        >
          Payment: {formatPaymentStatusLabel(financials.derivedPaymentStatus)}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-5">
        {notice && (
          <div className="rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs text-teal-800">
            {notice}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
            {errorMsg}
          </div>
        )}

        {/* Financial Breakdown Grid */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3">
            <p className="text-[#667085]">Initial Estimate</p>
            <p className="mt-1 text-base font-bold text-[#101828]">
              {formatCurrency(financials.initialEstimatedValue, currency)}
            </p>
          </div>
          <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3">
            <p className="text-[#667085]">Quoted Amount</p>
            <p className="mt-1 text-base font-bold text-[#101828]">
              {formatCurrency(financials.quotedAmount, currency)}
            </p>
          </div>
          <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3">
            <p className="text-teal-800">Final Agreed Amount</p>
            <p className="mt-1 text-base font-bold text-[#101828]">
              {formatCurrency(financials.finalDealValue, currency)}
            </p>
          </div>
          <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3">
            <p className="text-[#667085]">Discount Given</p>
            <p className="mt-1 text-base font-bold text-amber-700">
              {formatCurrency(financials.discountAmount, currency)}
            </p>
            {financials.discountReason && (
              <p className="text-[11px] text-[#667085] truncate">{financials.discountReason}</p>
            )}
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
            <p className="text-emerald-800">Total Amount Received</p>
            <p className="mt-1 text-base font-bold text-emerald-700">
              {formatCurrency(financials.amountCollected, currency)}
            </p>
          </div>
          <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3">
            <p className="text-[#667085]">Remaining Balance</p>
            <p className="mt-1 text-base font-bold text-[#101828]">
              {formatCurrency(financials.outstandingBalance, currency)}
            </p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3">
            <p className="text-rose-800">Overdue Installments</p>
            <p className="mt-1 text-base font-bold text-rose-700">
              {formatCurrency(financials.overduePaymentAmount, currency)}
            </p>
          </div>
          <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3">
            <p className="text-[#667085]">Collection Progress</p>
            <p className="mt-1 text-base font-bold text-[#101828]">
              {financials.paymentProgress}%
            </p>
            <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#E4E7EC] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#14B8A6]"
                style={{ width: `${financials.paymentProgress}%` }}
              />
            </div>
          </div>
        </div>

        {/* 6 Action Buttons */}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => {
              setErrorMsg(null);
              setShowRecordPayment(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Record Payment
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setErrorMsg(null);
              setShowInstallmentsModal(true);
            }}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Create Installment Plan
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setErrorMsg(null);
              setShowEditDeal(true);
            }}
          >
            <Edit3 className="h-3.5 w-3.5" />
            Edit Deal Amount
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleSendReminder(false)}
            disabled={busy === "reminder"}
          >
            {busy === "reminder" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Bell className="h-3.5 w-3.5" />
            )}
            Send Reminder Now
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowHistory((v) => !v)}
          >
            <History className="h-3.5 w-3.5" />
            {showHistory ? "Hide Payment History" : "View Payment History"}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowReminders((v) => !v)}
          >
            <Bell className="h-3.5 w-3.5" />
            {showReminders ? "Hide Reminder History" : `View Reminder History (${reminderLogs.length})`}
          </Button>

          <Button type="button" variant="outline" size="sm" onClick={handleDownloadReceipt}>
            <Download className="h-3.5 w-3.5" />
            Download Payment Receipt
          </Button>

          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={
              busy === "markPaid" ||
              financials.outstandingBalance > 0 ||
              financials.finalDealValue <= 0
            }
            onClick={handleMarkFullyPaid}
            title={
              financials.outstandingBalance > 0
                ? "Available only when remaining balance is 0"
                : "Confirm deal is fully paid"
            }
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-[#22D3EE]" />
            Mark as Fully Paid
          </Button>
        </div>

        {/* Automatic Reminder Status Indicator + Final Thank-You Status */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3.5 text-xs">
          <div>
            <p className="text-[#667085]">Next Scheduled Reminder</p>
            <p className="font-semibold text-[#101828]">
              {nextInstallment && paymentSettings?.auto_reminders_enabled !== false
                ? `${nextScheduledReminderDate} (${paymentSettings?.reminder_time || "10:00"})`
                : "None scheduled"}
            </p>
          </div>
          <div>
            <p className="text-[#667085]">Last Reminder Sent</p>
            <p className="font-semibold text-[#101828]">
              {lastSentReminder ? formatDateTime(lastSentReminder.sent_at) : "Never"}
            </p>
          </div>
          <div>
            <p className="text-[#667085]">Reminders Delivered</p>
            <p className="font-semibold text-[#101828]">{sentReminders.length}</p>
          </div>
          <div>
            <p className="text-[#667085]">Next Installment Balance</p>
            <p className="font-semibold text-[#101828]">
              {nextInstallment
                ? `${formatCurrency(
                    Math.max(nextInstallment.amount_due - nextInstallment.amount_paid, 0),
                    currency
                  )} (Due ${nextInstallment.due_date})`
                : "All paid / None"}
            </p>
          </div>
          <div>
            <p className="text-[#667085]">Final Thank-You Status</p>
            <p className="font-semibold text-[#101828]">
              {thankYouLog?.status === "sent"
                ? `Sent ${formatDateTime(thankYouLog.sent_at)}`
                : "Pending full payment"}
            </p>
          </div>
        </div>

        {/* Configured Payment Options (UPI & Bank) */}
        {(paymentSettings?.upi_enabled || paymentSettings?.bank_enabled) && (
          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            {paymentSettings.upi_enabled && paymentSettings.upi_id && (
              <div className="rounded-xl border border-[#E4E7EC] p-3">
                <p className="font-semibold text-[#101828]">UPI Details</p>
                <p className="text-[#475467] mt-1">UPI ID: {paymentSettings.upi_id}</p>
                {paymentSettings.upi_payee_name && (
                  <p className="text-[#667085]">Payee: {paymentSettings.upi_payee_name}</p>
                )}
              </div>
            )}
            {paymentSettings.bank_enabled && paymentSettings.bank_account_number && (
              <div className="rounded-xl border border-[#E4E7EC] p-3">
                <p className="font-semibold text-[#101828]">Bank Details</p>
                <p className="text-[#475467] mt-1">
                  {paymentSettings.bank_name} · A/C {paymentSettings.bank_account_number}
                </p>
                <p className="text-[#667085]">IFSC: {paymentSettings.bank_ifsc_code}</p>
              </div>
            )}
          </div>
        )}

        {/* Customer Payment Proof Verification Requests */}
        {verifications.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
            <h3 className="text-xs font-semibold text-amber-900 mb-2.5 flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-amber-600" />
              Customer Payment Proof Submissions ({verifications.length})
            </h3>
            <div className="space-y-2">
              {verifications.map((v) => (
                <div
                  key={v.id}
                  className="flex flex-col justify-between gap-2 rounded-lg border border-[#E4E7EC] bg-white p-3 text-xs sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="font-semibold text-[#101828]">
                      Ref/UTR: {v.transaction_reference || "Not provided"}{" "}
                      {v.screenshot_file_id ? "· Screenshot attached" : ""}
                    </p>
                    <p className="text-[#667085]">
                      Submitted {formatDateTime(v.created_at)} · Status:{" "}
                      <span className="font-medium capitalize">{v.status.replace("_", " ")}</span>
                    </p>
                  </div>
                  {(v.status === "pending_verification" ||
                    (v.status as string) === "pending_review") && (
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          setVerifyingReq(v);
                          setVerifyAmount(
                            String(
                              nextInstallment
                                ? Math.max(
                                    nextInstallment.amount_due - nextInstallment.amount_paid,
                                    0
                                  )
                                : financials.outstandingBalance
                            )
                          );
                        }}
                      >
                        Verify Customer Payment
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy === `verify-${v.id}`}
                        onClick={() => handleReviewVerification(v, "reject")}
                      >
                        Reject
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Reminder History Log */}
        {showReminders && (
          <div className="rounded-xl border border-[#E4E7EC] p-4">
            <h3 className="text-xs font-semibold text-[#101828] mb-2.5">
              Payment Reminder History ({reminderLogs.length})
            </h3>
            {reminderLogs.length === 0 ? (
              <p className="text-xs text-[#667085]">No payment reminders logged yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#F2F4F7] text-[#667085]">
                      <th className="pb-2 pr-3">Date</th>
                      <th className="pb-2 pr-3">Type</th>
                      <th className="pb-2 pr-3">Channel</th>
                      <th className="pb-2 pr-3">Status</th>
                      <th className="pb-2">Sent / Error</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F4F7]">
                    {reminderLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2 pr-3">{log.reminder_date}</td>
                        <td className="py-2 pr-3 font-medium">{log.reminder_type}</td>
                        <td className="py-2 pr-3 capitalize">{log.channel}</td>
                        <td className="py-2 pr-3">
                          <Badge
                            variant={
                              log.status === "sent"
                                ? "success"
                                : log.status === "failed"
                                ? "hot"
                                : "default"
                            }
                          >
                            {log.status}
                          </Badge>
                        </td>
                        <td className="py-2 text-[#667085]">
                          {log.sent_at
                            ? formatDateTime(log.sent_at)
                            : log.error_message || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Installment Schedule */}
        {installments.length > 0 && (
          <div className="rounded-xl border border-[#E4E7EC] p-4">
            <h3 className="text-xs font-semibold text-[#101828] mb-2.5">
              Installment Schedule ({installments.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#F2F4F7] text-[#667085]">
                    <th className="pb-2 pr-3">#</th>
                    <th className="pb-2 pr-3">Due Date</th>
                    <th className="pb-2 pr-3">Amount Due</th>
                    <th className="pb-2 pr-3">Paid</th>
                    <th className="pb-2 pr-3">Status</th>
                    <th className="pb-2">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F4F7]">
                  {installments.map((inst) => (
                    <tr key={inst.id}>
                      <td className="py-2 pr-3 font-medium">#{inst.installment_number}</td>
                      <td className="py-2 pr-3">{inst.due_date}</td>
                      <td className="py-2 pr-3 font-medium">
                        {formatCurrency(inst.amount_due, currency)}
                      </td>
                      <td className="py-2 pr-3 text-emerald-700 font-medium">
                        {formatCurrency(inst.amount_paid, currency)}
                      </td>
                      <td className="py-2 pr-3">
                        <Badge
                          variant={
                            inst.status === "paid"
                              ? "success"
                              : inst.status === "overdue"
                              ? "hot"
                              : inst.status === "partially_paid"
                              ? "warm"
                              : "default"
                          }
                        >
                          {inst.status.replace("_", " ")}
                        </Badge>
                      </td>
                      <td className="py-2 text-[#667085]">{inst.notes || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Payment History Ledger */}
        {showHistory && (
          <div className="rounded-xl border border-[#E4E7EC] p-4">
            <h3 className="text-xs font-semibold text-[#101828] mb-2.5">
              Immutable Payment Ledger ({payments.length})
            </h3>
            {payments.length === 0 ? (
              <p className="text-xs text-[#667085]">
                No payments recorded yet. Click &ldquo;Record Payment&rdquo; to log a verified transaction.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#F2F4F7] text-[#667085]">
                      <th className="pb-2 pr-3">Date</th>
                      <th className="pb-2 pr-3">Amount</th>
                      <th className="pb-2 pr-3">Method</th>
                      <th className="pb-2 pr-3">Reference</th>
                      <th className="pb-2 pr-3">Status</th>
                      <th className="pb-2 pr-3">Notes</th>
                      <th className="pb-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F4F7]">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 pr-3">{formatDateTime(p.payment_date)}</td>
                        <td className="py-2 pr-3 font-semibold text-[#101828]">
                          {formatCurrency(p.amount, currency)}
                        </td>
                        <td className="py-2 pr-3">{p.payment_method}</td>
                        <td className="py-2 pr-3 font-mono text-[11px]">
                          {p.transaction_reference || "—"}
                        </td>
                        <td className="py-2 pr-3">
                          <Badge
                            variant={
                              p.status === "paid"
                                ? "success"
                                : p.status === "refunded" || p.status === "failed"
                                ? "hot"
                                : "warm"
                            }
                          >
                            {p.status.replace("_", " ")}
                          </Badge>
                        </td>
                        <td className="py-2 pr-3 text-[#667085]">{p.notes || "—"}</td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setErrorMsg(null);
                              setCorrectingPayment(p);
                              const nextM: PaymentMethod =
                                p.payment_method === "UPI" ? "Cash" : "UPI";
                              setCorrectMethodVal(nextM);
                              setClearTxRef(nextM === "Cash" && Boolean(p.transaction_reference));
                              setCorrectReason(
                                nextM === "Cash"
                                  ? "Owner confirmed that the first installment was received in cash."
                                  : "Owner corrected payment method."
                              );
                            }}
                            className="text-[11px] font-medium text-[#14B8A6] hover:underline cursor-pointer"
                          >
                            Correct Method
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {auditLogs.length > 0 && (
              <div className="mt-4 border-t border-[#F2F4F7] pt-3">
                <h4 className="text-xs font-semibold text-[#101828] mb-2">
                  Financial Audit History ({auditLogs.length})
                </h4>
                <div className="space-y-1.5 text-[11px]">
                  {auditLogs.map((log) => {
                    const d = log.details as {
                      old_payment_method?: string;
                      new_payment_method?: string;
                      original_transaction_reference?: string | null;
                      correction_reason?: string;
                      amount?: number;
                      method?: string;
                    };
                    return (
                      <div
                        key={log.id}
                        className="rounded-lg bg-[#F9FAFB] px-3 py-2 border border-[#E4E7EC]"
                      >
                        <div className="flex justify-between font-medium text-[#101828]">
                          <span>
                            {log.event_type.replace(/_/g, " ")}
                            {d.old_payment_method && d.new_payment_method
                              ? `: ${d.old_payment_method} → ${d.new_payment_method}`
                              : d.amount
                              ? ` (${formatCurrency(d.amount, currency)})`
                              : ""}
                          </span>
                          <span className="text-[#667085]">{formatDateTime(log.created_at)}</span>
                        </div>
                        {d.correction_reason && (
                          <p className="text-[#475467] mt-0.5">Reason: {d.correction_reason}</p>
                        )}
                        {d.original_transaction_reference && (
                          <p className="text-[#667085]">
                            Original Ref preserved: {d.original_transaction_reference}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

      <p className="text-[11px] text-[#667085] px-6 pb-4">
        Future EMI / Lender Financing: Planned integration with authorized financing providers (not currently active).
      </p>

      {/* MODAL 5: Correct Payment Method */}
      {correctingPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/45 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#101828]">Correct Payment Method</h3>
              <button type="button" onClick={() => setCorrectingPayment(null)}>
                <X className="h-4 w-4 text-[#667085]" />
              </button>
            </div>
            <div className="rounded-xl bg-[#F9FAFB] p-3 border border-[#E4E7EC] text-xs mb-4 space-y-1">
              <p>
                Payment: <strong>{formatCurrency(correctingPayment.amount, currency)}</strong> (ID:{" "}
                <span className="font-mono">{correctingPayment.id.slice(0, 8)}...</span>)
              </p>
              <p>
                Current Method: <strong>{correctingPayment.payment_method}</strong>
                {correctingPayment.transaction_reference
                  ? ` · Ref: ${correctingPayment.transaction_reference}`
                  : ""}
              </p>
            </div>

            <form onSubmit={handleCorrectMethodSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">
                  Actual Payment Method
                </label>
                <Select
                  value={correctMethodVal}
                  onChange={(e) => setCorrectMethodVal(e.target.value as PaymentMethod)}
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank transfer">Bank transfer</option>
                  <option value="Card">Card</option>
                  <option value="Other">Other</option>
                </Select>
              </div>

              {correctingPayment.transaction_reference && (
                <label className="flex items-start gap-2 text-xs text-[#475467] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={clearTxRef}
                    onChange={(e) => setClearTxRef(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    Clear transaction reference (
                    <code className="text-[11px]">{correctingPayment.transaction_reference}</code>) —
                    original value will be preserved in audit history.
                  </span>
                </label>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">
                  Correction Reason *
                </label>
                <Textarea
                  required
                  value={correctReason}
                  onChange={(e) => setCorrectReason(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCorrectingPayment(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={busy === "correctMethod" || !correctReason.trim()}
                >
                  {busy === "correctMethod" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    "Confirm Method Correction"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Verify Customer Payment Proof */}
      {verifyingReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/45 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#101828]">Verify Customer Payment</h3>
              <button type="button" onClick={() => setVerifyingReq(null)}>
                <X className="h-4 w-4 text-[#667085]" />
              </button>
            </div>
            <p className="text-xs text-[#667085] mb-4">
              Submitted UTR/Ref: <strong>{verifyingReq.transaction_reference || "None"}</strong>
            </p>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">
                  Confirmed Amount Received ({currency})
                </label>
                <Input
                  type="number"
                  min="1"
                  step="any"
                  value={verifyAmount}
                  onChange={(e) => setVerifyAmount(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Method</label>
                <Select
                  value={verifyMethod}
                  onChange={(e) => setVerifyMethod(e.target.value as PaymentMethod)}
                >
                  <option value="UPI">UPI</option>
                  <option value="Bank transfer">Bank transfer</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                  <option value="Other">Other</option>
                </Select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setVerifyingReq(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={busy === `verify-${verifyingReq.id}`}
                  onClick={() => handleReviewVerification(verifyingReq, "verify")}
                >
                  {busy === `verify-${verifyingReq.id}` ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    "Confirm & Record Payment"
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
      </CardContent>

      {/* MODAL 1: Edit Deal Amount */}
      {showEditDeal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/45 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#101828]">Edit Deal Amounts</h3>
              <button type="button" onClick={() => setShowEditDeal(false)}>
                <X className="h-4 w-4 text-[#667085]" />
              </button>
            </div>
            <form onSubmit={handleSaveDeal} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">
                  Initial Estimate ({currency})
                </label>
                <Input
                  type="number"
                  min="0"
                  value={dealForm.initial_estimated_value}
                  onChange={(e) =>
                    setDealForm({ ...dealForm, initial_estimated_value: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">
                  Quoted Amount ({currency})
                </label>
                <Input
                  type="number"
                  min="0"
                  required
                  value={dealForm.quoted_amount}
                  onChange={(e) => setDealForm({ ...dealForm, quoted_amount: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">
                  Final Agreed Deal Amount ({currency})
                </label>
                <Input
                  type="number"
                  min="0"
                  required
                  value={dealForm.final_deal_value}
                  onChange={(e) =>
                    setDealForm({ ...dealForm, final_deal_value: e.target.value })
                  }
                />
                <p className="mt-1 text-[11px] text-[#667085]">
                  Calculated Discount:{" "}
                  {formatCurrency(
                    Math.max(
                      (Number(dealForm.quoted_amount) || 0) -
                        (Number(dealForm.final_deal_value) || 0),
                      0
                    ),
                    currency
                  )}
                </p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">
                  Discount Reason (optional)
                </label>
                <Input
                  value={dealForm.discount_reason}
                  onChange={(e) =>
                    setDealForm({ ...dealForm, discount_reason: e.target.value })
                  }
                  placeholder="e.g. Multi-unit package negotiation"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowEditDeal(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={busy === "deal"}>
                  {busy === "deal" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Save Deal"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Record Payment */}
      {showRecordPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/45 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#101828]">Record Verified Payment</h3>
              <button type="button" onClick={() => setShowRecordPayment(false)}>
                <X className="h-4 w-4 text-[#667085]" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#344054]">
                    Amount ({currency}) *
                  </label>
                  <Input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={paymentForm.amount}
                    onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#344054]">Method *</label>
                  <Select
                    value={paymentForm.payment_method}
                    onChange={(e) =>
                      setPaymentForm({
                        ...paymentForm,
                        payment_method: e.target.value as PaymentMethod,
                      })
                    }
                  >
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Bank transfer">Bank transfer</option>
                    <option value="Card">Card</option>
                    <option value="Other">Other</option>
                  </Select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#344054]">Date</label>
                  <Input
                    type="date"
                    value={paymentForm.payment_date}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, payment_date: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#344054]">Status</label>
                  <Select
                    value={paymentForm.status}
                    onChange={(e) =>
                      setPaymentForm({
                        ...paymentForm,
                        status: e.target.value as typeof paymentForm.status,
                      })
                    }
                  >
                    <option value="paid">Paid</option>
                    <option value="partially_paid">Partially paid</option>
                    <option value="pending">Pending</option>
                    <option value="failed">Failed</option>
                    <option value="refunded">Refunded</option>
                  </Select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">
                  Transaction Reference
                </label>
                <Input
                  value={paymentForm.transaction_reference}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, transaction_reference: e.target.value })
                  }
                  placeholder="UPI Ref / UTR / Receipt #"
                />
              </div>

              {installments.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#344054]">
                    Apply to Installment (optional)
                  </label>
                  <Select
                    value={paymentForm.installment_id}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, installment_id: e.target.value })
                    }
                  >
                    <option value="">Auto-allocate chronologically</option>
                    {installments
                      .filter((i) => i.status !== "paid")
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          #{i.installment_number} — Due {i.due_date} (
                          {formatCurrency(i.amount_due - i.amount_paid, currency)} left)
                        </option>
                      ))}
                  </Select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Notes</label>
                <Textarea
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                  placeholder="Payment verification notes..."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowRecordPayment(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={busy === "payment"}>
                  {busy === "payment" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    "Record Transaction"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Create Installment Plan */}
      {showInstallmentsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/45 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-bold text-[#101828]">Create Installment Plan</h3>
                <p className="text-xs text-[#667085]">
                  Final Agreed Deal Value:{" "}
                  <strong>{formatCurrency(financials.finalDealValue, currency)}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setShowInstallmentsModal(false)}>
                <X className="h-4 w-4 text-[#667085]" />
              </button>
            </div>

            <form onSubmit={handleCreateInstallments} className="space-y-3">
              {planRows.map((row, idx) => (
                <div
                  key={idx}
                  className="grid gap-2 sm:grid-cols-12 items-end rounded-xl border border-[#E4E7EC] p-3"
                >
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-[11px] font-medium text-[#344054]">
                      #{idx + 1} Due Date
                    </label>
                    <Input
                      type="date"
                      required
                      value={row.due_date}
                      onChange={(e) => {
                        const copy = [...planRows];
                        copy[idx].due_date = e.target.value;
                        setPlanRows(copy);
                      }}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-[11px] font-medium text-[#344054]">
                      Amount ({currency})
                    </label>
                    <Input
                      type="number"
                      min="1"
                      step="any"
                      required
                      value={row.amount_due}
                      onChange={(e) => {
                        const copy = [...planRows];
                        copy[idx].amount_due = e.target.value;
                        setPlanRows(copy);
                      }}
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-[11px] font-medium text-[#344054]">
                      Milestone / Notes
                    </label>
                    <Input
                      value={row.notes}
                      onChange={(e) => {
                        const copy = [...planRows];
                        copy[idx].notes = e.target.value;
                        setPlanRows(copy);
                      }}
                      placeholder="Advance / Completion"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    {planRows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setPlanRows(planRows.filter((_, i) => i !== idx))}
                        className="p-2 text-[#98A2B3] hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}

              <div className="flex items-center justify-between pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setPlanRows([
                      ...planRows,
                      {
                        due_date: new Date().toISOString().slice(0, 10),
                        amount_due: "0",
                        notes: "",
                      },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Installment
                </Button>

                <div className="text-xs font-medium">
                  Scheduled Total:{" "}
                  <span
                    className={
                      Math.abs(planTotal - financials.finalDealValue) <= 0.01
                        ? "text-emerald-600 font-bold"
                        : "text-rose-600 font-bold"
                    }
                  >
                    {formatCurrency(planTotal, currency)}
                  </span>{" "}
                  / {formatCurrency(financials.finalDealValue, currency)}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowInstallmentsModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={
                    busy === "installments" ||
                    Math.abs(planTotal - financials.finalDealValue) > 0.01
                  }
                >
                  {busy === "installments" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    "Save Installment Schedule"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Card>
  );
}
