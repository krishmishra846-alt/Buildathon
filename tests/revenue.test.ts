import { describe, expect, it } from "vitest";
import { computeRevenueAndPipelineMetrics } from "@/lib/metrics/revenue";
import type { FollowUpDraft, Lead } from "@/types/database";

function makeLead(overrides: Partial<Lead>): Lead {
  return {
    id: "id-" + Math.random().toString(36).slice(2),
    business_id: "biz-1",
    full_name: "Test Customer",
    phone: null,
    email: null,
    telegram_username: null,
    telegram_user_id: null,
    source: "telegram",
    service_interest: "Split AC Installation",
    notes: null,
    location: "Bengaluru",
    urgency: "immediate",
    timeline: null,
    stated_budget: null,
    estimated_value: 0,
    status: "New",
    lead_score: 50,
    score_band: "Warm",
    score_breakdown: {
      purchase_intent: 15,
      urgency: 15,
      budget_fit: 10,
      engagement: 5,
      information_completeness: 5,
    },
    ai_summary: null,
    recommended_action: null,
    is_demo: false,
    next_follow_up_at: null,
    last_contacted_at: null,
    created_at: "2026-12-12T10:00:00.000Z",
    updated_at: "2026-12-12T10:00:00.000Z",
    ...overrides,
  };
}

describe("LeadPulse Revenue & Pipeline Metrics", () => {
  const fixedNow = new Date("2026-12-12T12:00:00.000Z").getTime();

  it("attributes ₹30,000 open lead to Open Pipeline Value and not Converted Deal Value", () => {
    const leads = [
      makeLead({ status: "Qualified", estimated_value: 30000, lead_score: 85, score_band: "Hot" }),
      makeLead({ status: "Converted", estimated_value: 12000, lead_score: 90, score_band: "Hot" }),
      makeLead({ status: "Lost", estimated_value: 8000, lead_score: 60, score_band: "Warm" }),
    ];

    const m = computeRevenueAndPipelineMetrics(leads, [], fixedNow);
    expect(m.openPipelineValue).toBe(30000);
    expect(m.convertedDealValue).toBe(12000);
    expect(m.lostPipelineValue).toBe(8000);
  });

  it("calculates Potential Pipeline at Risk only for high-score open leads with passed deadlines", () => {
    const leads = [
      // Overdue + high score + open -> at risk!
      makeLead({
        status: "New",
        estimated_value: 30000,
        lead_score: 82,
        next_follow_up_at: "2026-12-12T08:00:00.000Z",
      }),
      // High score + open + future deadline -> NOT at risk
      makeLead({
        status: "Qualified",
        estimated_value: 15000,
        lead_score: 88,
        next_follow_up_at: "2026-12-13T10:00:00.000Z",
      }),
      // Overdue + high score + Converted -> NOT at risk
      makeLead({
        status: "Converted",
        estimated_value: 20000,
        lead_score: 95,
        next_follow_up_at: "2026-12-11T10:00:00.000Z",
      }),
    ];

    const m = computeRevenueAndPipelineMetrics(leads, [], fixedNow);
    expect(m.atRiskPipelineValue).toBe(30000);
    expect(m.leakageLeads).toHaveLength(1);
  });

  it("includes both overdue and due-today in Follow-ups Due and separates Upcoming", () => {
    const leads = [
      makeLead({
        status: "New",
        next_follow_up_at: "2026-12-12T09:00:00.000Z", // overdue
      }),
      makeLead({
        status: "Contacted",
        next_follow_up_at: "2026-12-12T16:00:00.000Z", // due today
      }),
      makeLead({
        status: "Qualified",
        next_follow_up_at: "2026-12-14T10:00:00.000Z", // upcoming
      }),
    ];

    const m = computeRevenueAndPipelineMetrics(leads, [], fixedNow);
    expect(m.overdueFollowUpsCount).toBe(1);
    expect(m.dueTodayFollowUpsCount).toBe(1);
    expect(m.followUpsDueCount).toBe(2);
    expect(m.upcomingFollowUpsCount).toBe(1);
  });

  it("excludes upcoming follow-ups from completion rate denominator and handles zero due", () => {
    const drafts: FollowUpDraft[] = [
      {
        id: "f1",
        business_id: "biz-1",
        lead_id: "l1",
        channel: "whatsapp",
        message_text: "Follow up 1",
        status: "completed",
        due_at: "2026-12-12T08:00:00.000Z",
        completed_at: "2026-12-12T09:00:00.000Z",
        created_at: "2026-12-11T08:00:00.000Z",
        updated_at: "2026-12-12T09:00:00.000Z",
      },
      {
        id: "f2",
        business_id: "biz-1",
        lead_id: "l2",
        channel: "whatsapp",
        message_text: "Follow up 2",
        status: "pending",
        due_at: "2026-12-14T10:00:00.000Z", // future upcoming
        completed_at: null,
        created_at: "2026-12-12T08:00:00.000Z",
        updated_at: "2026-12-12T08:00:00.000Z",
      },
    ];

    const m1 = computeRevenueAndPipelineMetrics([], drafts, fixedNow);
    expect(m1.followUpPerformance.completed).toBe(1);
    expect(m1.followUpPerformance.dueDenominator).toBe(1);
    expect(m1.followUpPerformance.upcoming).toBe(1);
    expect(m1.followUpPerformance.completionRate).toBe(100);

    const mZero = computeRevenueAndPipelineMetrics([], [drafts[1]], fixedNow);
    expect(mZero.followUpPerformance.dueDenominator).toBe(0);
    expect(mZero.followUpPerformance.completionRate).toBeNull();
  });
});
