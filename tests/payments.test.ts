import { describe, expect, it } from "vitest";
import { calculateDealFinancials } from "@/lib/metrics/payments";
import type { PaymentInstallment, PaymentRecord } from "@/types/database";

function makePayment(overrides: Partial<PaymentRecord>): PaymentRecord {
  return {
    id: "pay-1",
    business_id: "biz-1",
    lead_id: "lead-1",
    installment_id: null,
    amount: 0,
    payment_method: "UPI",
    payment_date: "2026-12-12T10:00:00.000Z",
    transaction_reference: null,
    status: "paid",
    notes: null,
    created_by: null,
    created_at: "2026-12-12T10:00:00.000Z",
    ...overrides,
  };
}

function makeInstallment(overrides: Partial<PaymentInstallment>): PaymentInstallment {
  return {
    id: "inst-1",
    business_id: "biz-1",
    lead_id: "lead-1",
    installment_number: 1,
    due_date: "2026-12-12",
    amount_due: 10000,
    amount_paid: 0,
    status: "pending",
    notes: null,
    paid_at: null,
    created_at: "2026-12-10T10:00:00.000Z",
    ...overrides,
  };
}

describe("Deal Negotiation & Payment Ledger Calculations", () => {
  const fixedNow = new Date("2026-12-12T12:00:00.000Z").getTime();

  it("handles full payment scenario cleanly", () => {
    const fin = calculateDealFinancials(
      {
        estimated_value: 30000,
        initial_estimated_value: 30000,
        quoted_amount: 30000,
        final_deal_value: 30000,
      },
      [makePayment({ amount: 30000, status: "paid" })],
      [],
      fixedNow
    );

    expect(fin.discountAmount).toBe(0);
    expect(fin.amountCollected).toBe(30000);
    expect(fin.outstandingBalance).toBe(0);
    expect(fin.paymentProgress).toBe(100);
    expect(fin.derivedPaymentStatus).toBe("paid");
  });

  it("handles partial payment scenario (₹30k agreed, ₹20k paid -> ₹10k remaining)", () => {
    const fin = calculateDealFinancials(
      {
        estimated_value: 30000,
        initial_estimated_value: 30000,
        quoted_amount: 30000,
        final_deal_value: 30000,
      },
      [makePayment({ amount: 20000, status: "partially_paid" })],
      [],
      fixedNow
    );

    expect(fin.amountCollected).toBe(20000);
    expect(fin.outstandingBalance).toBe(10000);
    expect(fin.paymentProgress).toBe(66.67);
    expect(fin.derivedPaymentStatus).toBe("partially_paid");
  });

  it("never confuses negotiated discount with unpaid balance", () => {
    const fin = calculateDealFinancials(
      {
        estimated_value: 20000,
        initial_estimated_value: 30000,
        quoted_amount: 30000,
        final_deal_value: 20000,
        discount_reason: "Multi-unit discount",
      },
      [makePayment({ amount: 20000, status: "paid" })],
      [],
      fixedNow
    );

    expect(fin.discountAmount).toBe(10000);
    expect(fin.amountCollected).toBe(20000);
    expect(fin.outstandingBalance).toBe(0);
    expect(fin.derivedPaymentStatus).toBe("paid");
  });

  it("counts only past-due unpaid installment portions as overdue (excludes future)", () => {
    const installments = [
      makeInstallment({
        id: "i1",
        installment_number: 1,
        due_date: "2026-12-10", // past due
        amount_due: 10000,
        amount_paid: 4000, // 6000 unpaid overdue
        status: "partially_paid",
      }),
      makeInstallment({
        id: "i2",
        installment_number: 2,
        due_date: "2026-12-20", // future
        amount_due: 20000,
        amount_paid: 0,
        status: "pending",
      }),
    ];

    const fin = calculateDealFinancials(
      {
        estimated_value: 30000,
        final_deal_value: 30000,
      },
      [makePayment({ amount: 4000, status: "partially_paid" })],
      installments,
      fixedNow
    );

    expect(fin.overduePaymentAmount).toBe(6000);
    expect(fin.outstandingBalance).toBe(26000);
    expect(fin.derivedPaymentStatus).toBe("overdue");
  });

  it("subtracts refunds from collected amount and restores remaining balance", () => {
    const fin = calculateDealFinancials(
      {
        estimated_value: 30000,
        final_deal_value: 30000,
      },
      [
        makePayment({ id: "p1", amount: 20000, status: "paid" }),
        makePayment({ id: "p2", amount: 5000, status: "refunded" }),
      ],
      [],
      fixedNow
    );

    expect(fin.amountCollected).toBe(15000);
    expect(fin.refundedAmount).toBe(5000);
    expect(fin.outstandingBalance).toBe(15000);
  });
});
