import { describe, expect, it } from "vitest";
import {
  calculateDealFinancials,
  formatPaymentStatusLabel,
} from "@/lib/metrics/payments";
import { computeRevenueAndPipelineMetrics } from "@/lib/metrics/revenue";
import type { Lead, PaymentRecord } from "@/types/database";

function makeLead(overrides: Partial<Lead>): Lead {
  return {
    id: "9aecc3cc-f2c8-440b-b6d7-74a664f3b3c2",
    business_id: "75438759-387e-4c06-ba8e-bfef09ba48c2",
    full_name: "Whiteghost",
    phone: null,
    email: null,
    telegram_username: "Ugug12507",
    telegram_user_id: "7171474239",
    source: "telegram",
    service_interest: "Split AC Installation",
    notes: null,
    location: "Vasanth Nagar",
    urgency: "this_week",
    timeline: null,
    stated_budget: "30k",
    estimated_value: 30000,
    initial_estimated_value: 25000,
    quoted_amount: 25000,
    final_deal_value: 24000,
    discount_amount: 1000,
    discount_reason: "installation charges",
    payment_status: "partially_paid",
    status: "Converted",
    lead_score: 58,
    score_band: "Warm",
    score_breakdown: {
      purchase_intent: 5,
      urgency: 15,
      budget_fit: 18,
      engagement: 10,
      information_completeness: 10,
    },
    ai_summary: null,
    recommended_action: null,
    is_demo: false,
    next_follow_up_at: null,
    last_contacted_at: null,
    created_at: "2026-12-12T19:53:52.147Z",
    updated_at: "2026-12-12T21:36:56.464Z",
    ...overrides,
  };
}

function makePayment(overrides: Partial<PaymentRecord>): PaymentRecord {
  return {
    id: "p-" + Math.random().toString(36).slice(2),
    business_id: "75438759-387e-4c06-ba8e-bfef09ba48c2",
    lead_id: "9aecc3cc-f2c8-440b-b6d7-74a664f3b3c2",
    installment_id: null,
    amount: 5000,
    payment_method: "UPI",
    payment_date: "2026-12-12T20:00:00.000Z",
    transaction_reference: null,
    status: "paid",
    notes: null,
    created_by: "56dd9f41-f810-4563-945a-e66bf2c68c94",
    created_at: "2026-12-12T20:00:00.000Z",
    ...overrides,
  };
}

describe("Deal Conversion, Cash + UPI Payments & Financial Analytics (Scenarios A-E)", () => {
  const fixedNow = new Date("2026-12-13T10:00:00.000Z").getTime();

  it("Scenario A: ₹24,000 converted deal, ₹5,000 Cash + ₹5,000 UPI -> ₹10,000 collected, ₹14,000 outstanding, 41.67% progress", () => {
    const lead = makeLead({ status: "Converted", final_deal_value: 24000, estimated_value: 24000 });
    const payments = [
      makePayment({ amount: 5000, payment_method: "Cash", status: "paid" }),
      makePayment({ amount: 5000, payment_method: "UPI", status: "partially_paid" }),
    ];

    const m = computeRevenueAndPipelineMetrics([lead], [], fixedNow, payments, []);
    expect(m.openPipelineValue).toBe(0);
    expect(m.financialOverview.confirmedDealValue).toBe(24000);
    expect(m.financialOverview.amountCollected).toBe(10000);
    expect(m.financialOverview.outstandingBalance).toBe(14000);
    expect(m.financialOverview.paymentCollectionProgress).toBe(41.67);
    expect(m.financialOverview.paymentMethodBreakdown.Cash).toBe(5000);
    expect(m.financialOverview.paymentMethodBreakdown.UPI).toBe(5000);
    expect(m.financialOverview.totalDiscountsGiven).toBe(1000);
  });

  it("Scenario B: flags unconverted lead with payments for owner confirmation", () => {
    const unconvertedLead = makeLead({ status: "Contacted", estimated_value: 30000, final_deal_value: 24000 });
    const payments = [
      makePayment({ amount: 5000, payment_method: "UPI", status: "paid" }),
      makePayment({ amount: 5000, payment_method: "UPI", status: "partially_paid" }),
    ];

    const m = computeRevenueAndPipelineMetrics([unconvertedLead], [], fixedNow, payments, []);
    expect(m.openPipelineValue).toBe(30000);
    expect(m.financialOverview.confirmedDealValue).toBe(0);
    expect(m.financialOverview.amountCollected).toBe(10000);
    expect(m.financialOverview.unconfirmedPaidLeads).toHaveLength(1);
    expect(m.financialOverview.unconfirmedPaidLeads[0].lead.id).toBe(unconvertedLead.id);
    expect(m.financialOverview.unconfirmedPaidLeads[0].amountCollected).toBe(10000);
  });

  it("Scenario E: final installment paid -> outstanding 0 and status Fully Paid", () => {
    const lead = makeLead({ status: "Converted", final_deal_value: 24000 });
    const payments = [
      makePayment({ amount: 5000, payment_method: "Cash", status: "paid" }),
      makePayment({ amount: 19000, payment_method: "UPI", status: "paid" }),
    ];

    const fin = calculateDealFinancials(lead, payments, [], fixedNow);
    expect(fin.outstandingBalance).toBe(0);
    expect(fin.paymentProgress).toBe(100);
    expect(fin.derivedPaymentStatus).toBe("paid");
    expect(formatPaymentStatusLabel(fin.derivedPaymentStatus)).toBe("Fully Paid");
  });
});
