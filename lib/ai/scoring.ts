import type { ScoreBand, ScoreBreakdown, UrgencyLevel } from "@/types/database";

export interface ScoringInput {
  serviceInterest?: string | null;
  urgency?: UrgencyLevel | string | null;
  statedBudget?: string | null;
  estimatedValue?: number | null;
  typicalMinValue?: number;
  typicalMaxValue?: number;
  fullName?: string | null;
  phone?: string | null;
  email?: string | null;
  telegramUsername?: string | null;
  location?: string | null;
  notes?: string | null;
  messageCount?: number;
  aiPurchaseIntentSignal?: number; // 0-30
  aiEngagementSignal?: number; // 0-20
  aiEvidence?: string[];
}

export interface ScoringResult {
  lead_score: number;
  score_band: ScoreBand;
  score_breakdown: ScoreBreakdown;
}

export function getScoreBand(score: number): ScoreBand {
  if (score >= 75) return "Hot";
  if (score >= 50) return "Warm";
  return "Cold";
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function calculateLeadScore(input: ScoringInput): ScoringResult {
  const evidence: string[] = [...(input.aiEvidence ?? [])];

  // 1. Purchase Intent (0-30)
  let purchaseIntent = 10;
  if (typeof input.aiPurchaseIntentSignal === "number") {
    purchaseIntent = clamp(input.aiPurchaseIntentSignal, 0, 30);
  } else {
    const notesLower = (input.notes ?? "").toLowerCase();
    const serviceLower = (input.serviceInterest ?? "").toLowerCase();
    if (
      notesLower.includes("install") ||
      notesLower.includes("book") ||
      notesLower.includes("today") ||
      notesLower.includes("repair") ||
      notesLower.includes("quote") ||
      notesLower.includes("amc")
    ) {
      purchaseIntent = 24;
      evidence.push("Strong service/booking keywords in enquiry");
    } else if (serviceLower.length > 2) {
      purchaseIntent = 16;
      evidence.push("Specific service interest identified");
    }
    if (notesLower.includes("just checking") || notesLower.includes("only price")) {
      purchaseIntent = Math.min(purchaseIntent, 12);
      evidence.push("Exploratory price-checking language");
    }
  }

  // 2. Urgency (0-20)
  let urgencyScore = 5;
  switch (input.urgency) {
    case "immediate":
      urgencyScore = 20;
      evidence.push("Immediate urgency (same-day / 24-48h)");
      break;
    case "this_week":
      urgencyScore = 15;
      evidence.push("Needs service this week");
      break;
    case "this_month":
      urgencyScore = 10;
      evidence.push("Planning within this month");
      break;
    case "exploring":
      urgencyScore = 4;
      evidence.push("Early exploration stage");
      break;
    default:
      urgencyScore = 7;
      break;
  }

  // 3. Budget Fit (0-20)
  let budgetFit = 8;
  const minVal = input.typicalMinValue ?? 1000;
  const maxVal = input.typicalMaxValue ?? 50000;
  const est = input.estimatedValue ?? 0;

  if (est > 0) {
    if (est >= minVal && est <= maxVal * 1.5) {
      budgetFit = 18;
      evidence.push(`Estimated value (${est}) aligns with business deal range`);
    } else if (est > maxVal * 1.5) {
      budgetFit = 20;
      evidence.push(`High-value opportunity (${est}) above typical range`);
    } else if (est >= minVal * 0.5) {
      budgetFit = 12;
    } else {
      budgetFit = 7;
    }
  } else if (input.statedBudget && input.statedBudget.trim().length > 0) {
    budgetFit = 14;
    evidence.push(`Customer stated budget: ${input.statedBudget}`);
  }

  // 4. Engagement (0-20)
  let engagement = 10;
  if (typeof input.aiEngagementSignal === "number") {
    engagement = clamp(input.aiEngagementSignal, 0, 20);
  } else if (typeof input.messageCount === "number") {
    if (input.messageCount >= 5) {
      engagement = 18;
      evidence.push(`High conversational engagement (${input.messageCount} messages)`);
    } else if (input.messageCount >= 3) {
      engagement = 14;
    } else if (input.messageCount >= 1) {
      engagement = 10;
    }
  } else if (input.notes && input.notes.length > 40) {
    engagement = 14;
  }

  // 5. Information Completeness (0-10)
  let completeness = 0;
  if (input.fullName && input.fullName.trim().length >= 2) completeness += 2;
  if (input.serviceInterest && input.serviceInterest.trim().length >= 2) completeness += 2;
  if (input.location && input.location.trim().length >= 2) completeness += 2;
  if (input.phone || input.email || input.telegramUsername) completeness += 2;
  if (input.statedBudget || (input.estimatedValue && input.estimatedValue > 0) || input.urgency) {
    completeness += 2;
  }

  const total = clamp(
    purchaseIntent + urgencyScore + budgetFit + engagement + completeness,
    0,
    100
  );

  return {
    lead_score: total,
    score_band: getScoreBand(total),
    score_breakdown: {
      purchase_intent: purchaseIntent,
      urgency: urgencyScore,
      budget_fit: budgetFit,
      engagement,
      information_completeness: completeness,
      evidence: Array.from(new Set(evidence)).slice(0, 6),
      model_note:
        "Explainable 100-point heuristic & signal score (not a statistical conversion prediction model).",
    },
  };
}
