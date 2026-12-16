import { describe, expect, it, vi } from "vitest";
import { computeRevenueAndPipelineMetrics } from "@/lib/metrics/revenue";
import type { Lead, PaymentInstallment, PaymentRecord } from "@/types/database";

vi.mock("@/lib/supabase/business", () => ({
  getAuthenticatedBusiness: vi.fn().mockResolvedValue({ user: null, business: null }),
}));

import { POST as correctMethodPost } from "@/app/api/leads/[id]/payments/[paymentId]/correct-method/route";

describe("Payment Method Classification & Correction", () => {
  const fixedNow = new Date("2026-12-13T10:00:00.000Z").getTime();

  it("classifies ₹5,000 Cash + ₹5,000 UPI correctly without double counting installments", () => {
    const lead: Lead = {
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
      estimated_value: 24000,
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
    };

    const payments: PaymentRecord[] = [
      {
        id: "4170ea4f-6d04-44d8-b9ad-8d26b84bcc23",
        business_id: lead.business_id,
        lead_id: lead.id,
        installment_id: null,
        amount: 5000,
        payment_method: "Cash",
        payment_date: "2026-12-12T00:00:00.000Z",
        transaction_reference: null,
        status: "paid",
        notes: "1st emi",
        created_by: "owner-1",
        created_at: "2026-12-12T20:42:07.409Z",
      },
      {
        id: "06365f6d-8e66-4db5-bfdb-29a545bfb734",
        business_id: lead.business_id,
        lead_id: lead.id,
        installment_id: "inst-2",
        amount: 5000,
        payment_method: "UPI",
        payment_date: "2026-12-12T21:36:56.464Z",
        transaction_reference: null,
        status: "partially_paid",
        notes: "Owner-approved Telegram payment proof",
        created_by: "owner-1",
        created_at: "2026-12-12T21:36:56.464Z",
      },
    ];

    const installments: PaymentInstallment[] = [
      {
        id: "inst-1",
        business_id: lead.business_id,
        lead_id: lead.id,
        installment_number: 1,
        due_date: "2026-12-26",
        amount_due: 5000,
        amount_paid: 5000,
        status: "paid",
        notes: "Completion",
        paid_at: "2026-12-12T20:44:12.440Z",
        created_at: "2026-12-12T20:44:13.072Z",
      },
      {
        id: "inst-2",
        business_id: lead.business_id,
        lead_id: lead.id,
        installment_number: 2,
        due_date: "2027-01-27",
        amount_due: 5000,
        amount_paid: 5000,
        status: "paid",
        notes: null,
        paid_at: "2026-12-12T21:36:56.464Z",
        created_at: "2026-12-12T20:44:13.072Z",
      },
    ];

    const m = computeRevenueAndPipelineMetrics([lead], [], fixedNow, payments, installments);
    expect(m.financialOverview.paymentMethodBreakdown.Cash).toBe(5000);
    expect(m.financialOverview.paymentMethodBreakdown.UPI).toBe(5000);
    expect(m.financialOverview.amountCollected).toBe(10000);
    expect(m.financialOverview.confirmedDealValue).toBe(24000);
    expect(m.financialOverview.outstandingBalance).toBe(14000);
    expect(m.financialOverview.paymentCollectionProgress).toBe(41.67);
  });

  it("rejects unauthorized payment method correction with 401", async () => {
    const req = new Request(
      "http://localhost/api/leads/9aecc3cc-f2c8-440b-b6d7-74a664f3b3c2/payments/4170ea4f-6d04-44d8-b9ad-8d26b84bcc23/correct-method",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          new_method: "Cash",
          clear_transaction_reference: true,
          reason: "Owner confirmed that the first installment was received in cash.",
          owner_confirmed: true,
        }),
      }
    );

    const res = await correctMethodPost(req, {
      params: Promise.resolve({
        id: "9aecc3cc-f2c8-440b-b6d7-74a664f3b3c2",
        paymentId: "4170ea4f-6d04-44d8-b9ad-8d26b84bcc23",
      }),
    });
    expect(res.status).toBe(401);
  });
});
