import { describe, expect, it } from "vitest";
import { calculateLeadScore, getScoreBand } from "@/lib/ai/scoring";
import { agentOutputSchema, leadFormSchema } from "@/schemas";

describe("LeadPulse 100-Point Scoring Engine", () => {
  it("classifies Hot (75-100), Warm (50-74), and Cold (0-49) correctly", () => {
    expect(getScoreBand(100)).toBe("Hot");
    expect(getScoreBand(75)).toBe("Hot");
    expect(getScoreBand(74)).toBe("Warm");
    expect(getScoreBand(50)).toBe("Warm");
    expect(getScoreBand(49)).toBe("Cold");
    expect(getScoreBand(0)).toBe("Cold");
  });

  it("scores an urgent complete AC installation lead as Hot", () => {
    const result = calculateLeadScore({
      serviceInterest: "Split AC Installation",
      urgency: "immediate",
      estimatedValue: 15000,
      typicalMinValue: 1000,
      typicalMaxValue: 50000,
      fullName: "Rohan Sharma",
      phone: "+91 9845011223",
      location: "Indiranagar",
      notes: "Need 2 split ACs installed today",
      aiPurchaseIntentSignal: 28,
      aiEngagementSignal: 18,
    });

    expect(result.lead_score).toBeGreaterThanOrEqual(75);
    expect(result.score_band).toBe("Hot");
    expect(result.score_breakdown.purchase_intent).toBe(28);
    expect(result.score_breakdown.urgency).toBe(20);
    expect(result.score_breakdown.information_completeness).toBe(10);
  });

  it("scores a vague price-checking enquiry as Cold", () => {
    const result = calculateLeadScore({
      serviceInterest: "AC",
      urgency: "exploring",
      estimatedValue: 0,
      notes: "just checking only price",
      aiPurchaseIntentSignal: 8,
      aiEngagementSignal: 6,
    });

    expect(result.lead_score).toBeLessThan(50);
    expect(result.score_band).toBe("Cold");
  });

  it("validates agent structured output with Zod", () => {
    const valid = agentOutputSchema.safeParse({
      reply_text: "Which area in Bengaluru do you need AC repair in?",
      detected_intent: "urgent_repair",
      service_interest: "Emergency AC Repair",
      urgency: "immediate",
      missing_fields: ["location"],
      ready_to_create_lead: false,
      request_human: false,
    });
    expect(valid.success).toBe(true);
  });

  it("allows nullable phone on Telegram-originated leads", () => {
    const valid = leadFormSchema.safeParse({
      full_name: "Telegram User",
      phone: null,
      telegram_username: "tg_user",
      source: "telegram",
      service_interest: "Split AC Installation",
      estimated_value: 5000,
      status: "New",
    });
    expect(valid.success).toBe(true);
  });
});
