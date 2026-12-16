import type {
  Lead,
  PaymentInstallment,
  PaymentRecord,
  PaymentStatus,
} from "@/types/database";

export interface DealFinancials {
  initialEstimatedValue: number;
  quotedAmount: number;
  finalDealValue: number;
  discountAmount: number;
  discountReason: string | null;
  amountCollected: number;
  refundedAmount: number;
  outstandingBalance: number;
  overduePaymentAmount: number;
  paymentProgress: number; // 0-100
  derivedPaymentStatus: PaymentStatus;
}

export function getStartOfTodayDateString(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isInstallmentOverdue(
  installment: Pick<PaymentInstallment, "due_date" | "status" | "amount_due" | "amount_paid">,
  nowMs: number = Date.now()
): boolean {
  if (installment.status === "paid") return false;
  const unpaid = Math.max(
    (Number(installment.amount_due) || 0) - (Number(installment.amount_paid) || 0),
    0
  );
  if (unpaid <= 0) return false;
  const todayStr = getStartOfTodayDateString(nowMs);
  return installment.due_date < todayStr;
}

export function calculateDealFinancials(
  lead: Pick<
    Lead,
    | "estimated_value"
    | "initial_estimated_value"
    | "quoted_amount"
    | "final_deal_value"
    | "discount_reason"
    | "payment_status"
  >,
  payments: PaymentRecord[] = [],
  installments: PaymentInstallment[] = [],
  nowMs: number = Date.now()
): DealFinancials {
  const initialEstimatedValue = Math.max(
    Number(lead.initial_estimated_value ?? lead.estimated_value ?? 0) || 0,
    0
  );
  const quotedAmount = Math.max(
    Number(lead.quoted_amount ?? initialEstimatedValue) || 0,
    0
  );
  const finalDealValue = Math.max(
    Number(lead.final_deal_value ?? quotedAmount) || 0,
    0
  );

  // Discount is strictly Quoted - Final Agreed (never confused with unpaid balance)
  const discountAmount = Math.max(quotedAmount - finalDealValue, 0);

  // Ledger: collected = (paid + partially_paid) - refunded
  const grossCollected = payments
    .filter((p) => p.status === "paid" || p.status === "partially_paid")
    .reduce((sum, p) => sum + Math.max(Number(p.amount) || 0, 0), 0);

  const refundedAmount = payments
    .filter((p) => p.status === "refunded")
    .reduce((sum, p) => sum + Math.max(Number(p.amount) || 0, 0), 0);

  const amountCollected = Math.max(grossCollected - refundedAmount, 0);
  const outstandingBalance = Math.max(finalDealValue - amountCollected, 0);

  // Overdue installments: strictly unpaid portion of installments whose due_date < today
  const overduePaymentAmount = installments
    .filter((inst) => isInstallmentOverdue(inst, nowMs))
    .reduce(
      (sum, inst) =>
        sum +
        Math.max((Number(inst.amount_due) || 0) - (Number(inst.amount_paid) || 0), 0),
      0
    );

  const paymentProgress =
    finalDealValue > 0
      ? Math.min(100, Math.round((amountCollected / finalDealValue) * 10000) / 100)
      : 0;

  let derivedPaymentStatus: PaymentStatus = "pending";
  if (finalDealValue > 0 && outstandingBalance === 0 && amountCollected > 0) {
    derivedPaymentStatus = "paid";
  } else if (overduePaymentAmount > 0) {
    derivedPaymentStatus = "overdue";
  } else if (amountCollected > 0 && outstandingBalance > 0) {
    derivedPaymentStatus = "partially_paid";
  } else if (refundedAmount > 0 && amountCollected === 0) {
    derivedPaymentStatus = "refunded";
  } else if (lead.payment_status === "failed") {
    derivedPaymentStatus = "failed";
  }

  return {
    initialEstimatedValue,
    quotedAmount,
    finalDealValue,
    discountAmount,
    discountReason: lead.discount_reason ?? null,
    amountCollected,
    refundedAmount,
    outstandingBalance,
    overduePaymentAmount,
    paymentProgress,
    derivedPaymentStatus,
  };
}

export function formatPaymentStatusLabel(status?: PaymentStatus | string | null): string {
  switch (status) {
    case "paid":
      return "Fully Paid";
    case "partially_paid":
      return "Partially Paid";
    case "overdue":
      return "Overdue";
    case "refunded":
      return "Refunded";
    case "failed":
      return "Failed";
    default:
      return "Unpaid";
  }
}
