import type {
  FollowUpDraft,
  Lead,
  LeadActivity,
  PaymentInstallment,
  PaymentRecord,
} from "@/types/database";
import {
  calculateDealFinancials,
  getStartOfTodayDateString,
  isInstallmentOverdue,
} from "@/lib/metrics/payments";

export interface RevenueAndPipelineMetrics {
  totalLeads: number;
  openLeadsCount: number;
  hotLeadsCount: number;
  convertedCount: number;
  lostCount: number;
  openPipelineValue: number; // Estimated value of all open leads (New, Contacted, Qualified)
  convertedDealValue: number; // Confirmed value of Converted leads only
  lostPipelineValue: number;
  atRiskPipelineValue: number; // Estimated value of high-score open leads with passed deadlines
  followUpsDueCount: number; // Overdue + due today
  overdueFollowUpsCount: number;
  dueTodayFollowUpsCount: number;
  upcomingFollowUpsCount: number;
  leakageLeads: Lead[];
  upcomingFollowUpLeads: Lead[];
  dueFollowUpLeads: Lead[];
  highPriorityLeads: Lead[];
  statusData: { status: string; count: number }[];
  sourceData: { name: string; count: number }[];
  bandData: { name: string; value: number; color: string }[];
  funnelSteps: { label: string; count: number }[];
  weeklyData: { day: string; leads: number }[];
  acquisitionData: { date: string; leads: number }[];
  followUpPerformance: {
    completed: number;
    overdue: number;
    dueToday: number;
    upcoming: number;
    dueDenominator: number;
    completionRate: number | null;
    total: number;
  };
  financialOverview: {
    confirmedDealValue: number;
    amountCollected: number;
    outstandingBalance: number;
    overduePaymentAmount: number;
    totalDiscountsGiven: number;
    paymentCollectionProgress: number;
    paymentMethodBreakdown: {
      Cash: number;
      UPI: number;
      "Bank transfer": number;
      Card: number;
      Other: number;
    };
    unconfirmedPaidLeads: {
      lead: Lead;
      amountCollected: number;
      finalDealValue: number;
    }[];
    overdueInstallments: PaymentInstallment[];
    upcomingInstallments: PaymentInstallment[];
  };
  velocityMetrics: {
    leadsThisWeek: number;
    leadsPrevWeek: number;
    velocityChangePct: number | null;
    leadsPerDay7d: number;
    medianFirstResponseMinutes: number | null;
    medianQualificationMinutes: number | null;
    avgConversionHours: number | null;
    sourcePerformance: {
      source: string;
      total: number;
      converted: number;
      conversionRate: number;
      confirmedRevenue: number;
    }[];
    servicePerformance: {
      service: string;
      total: number;
      converted: number;
      conversionRate: number;
      confirmedRevenue: number;
    }[];
  };
}

export function isOpenLeadStatus(status: string): boolean {
  return status !== "Converted" && status !== "Lost";
}

function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10;
  }
  return Math.round(sorted[mid] * 10) / 10;
}

export function computeRevenueAndPipelineMetrics(
  leads: Lead[],
  followUps: FollowUpDraft[] = [],
  nowMs: number = Date.now(),
  payments: PaymentRecord[] = [],
  installments: PaymentInstallment[] = [],
  activities: LeadActivity[] = []
): RevenueAndPipelineMetrics {
  const nowDate = new Date(nowMs);
  const startOfTodayMs = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate()
  ).getTime();
  const endOfTodayMs = startOfTodayMs + 86400000 - 1;

  const openLeads = leads.filter((l) => isOpenLeadStatus(l.status));
  const convertedLeads = leads.filter((l) => l.status === "Converted");
  const lostLeads = leads.filter((l) => l.status === "Lost");
  const hotLeads = leads.filter((l) => l.score_band === "Hot");

  const openPipelineValue = openLeads.reduce(
    (sum, l) => sum + (Number(l.estimated_value) || 0),
    0
  );
  const convertedDealValue = convertedLeads.reduce(
    (sum, l) => sum + (Number(l.final_deal_value ?? l.estimated_value) || 0),
    0
  );
  const lostPipelineValue = lostLeads.reduce(
    (sum, l) => sum + (Number(l.estimated_value) || 0),
    0
  );

  // Follow-ups Due = overdue (< nowMs) + due today (<= endOfTodayMs) for open leads
  const dueFollowUpLeads = openLeads.filter((l) => {
    if (!l.next_follow_up_at) return false;
    return new Date(l.next_follow_up_at).getTime() <= endOfTodayMs;
  });

  const overdueFollowUps = dueFollowUpLeads.filter(
    (l) => new Date(l.next_follow_up_at!).getTime() < nowMs
  );
  const dueTodayFollowUps = dueFollowUpLeads.filter(
    (l) => new Date(l.next_follow_up_at!).getTime() >= nowMs
  );

  const upcomingFollowUpLeads = openLeads
    .filter((l) => {
      if (!l.next_follow_up_at) return false;
      return new Date(l.next_follow_up_at).getTime() > endOfTodayMs;
    })
    .sort(
      (a, b) =>
        new Date(a.next_follow_up_at!).getTime() - new Date(b.next_follow_up_at!).getTime()
    );

  // Potential Pipeline at Risk = Hot open leads (score >= 75) whose follow-up deadline has actually passed
  const leakageLeads = openLeads
    .filter(
      (l) =>
        l.lead_score >= 75 &&
        l.next_follow_up_at &&
        new Date(l.next_follow_up_at).getTime() < nowMs
    )
    .sort((a, b) => b.lead_score - a.lead_score);

  const atRiskPipelineValue = leakageLeads.reduce(
    (sum, l) => sum + (Number(l.estimated_value) || 0),
    0
  );

  const statusOrder = ["New", "Contacted", "Qualified", "Converted", "Lost"];
  const statusData = statusOrder.map((st) => ({
    status: st,
    count: leads.filter((l) => l.status === st).length,
  }));

  const sources = ["telegram", "manual", "csv", "website"];
  const sourceData = sources.map((s) => ({
    name: s,
    count: leads.filter((l) => l.source === s).length,
  }));

  const bandData = [
    { name: "Hot", value: leads.filter((l) => l.score_band === "Hot").length, color: "#EF4444" },
    { name: "Warm", value: leads.filter((l) => l.score_band === "Warm").length, color: "#F59E0B" },
    { name: "Cold", value: leads.filter((l) => l.score_band === "Cold").length, color: "#94A3B8" },
  ];

  const funnelSteps = [
    { label: "Total Enquiries", count: leads.length },
    {
      label: "Contacted+",
      count: leads.filter((l) => ["Contacted", "Qualified", "Converted"].includes(l.status)).length,
    },
    {
      label: "Qualified+",
      count: leads.filter((l) => ["Qualified", "Converted"].includes(l.status)).length,
    },
    {
      label: "Converted",
      count: convertedLeads.length,
    },
  ];

  const weeklyData = Array.from({ length: 7 }).map((_, idx) => {
    const d = new Date(nowMs - (6 - idx) * 86400000);
    const dayKey = d.toISOString().slice(0, 10);
    return {
      day: d.toLocaleDateString("en-US", { weekday: "short" }),
      leads: leads.filter((l) => l.created_at.slice(0, 10) === dayKey).length,
    };
  });

  const acquisitionData = Array.from({ length: 10 }).map((_, idx) => {
    const d = new Date(nowMs - (9 - idx) * 86400000);
    const key = d.toISOString().slice(0, 10);
    return {
      date: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      leads: leads.filter((l) => l.created_at.slice(0, 10) === key).length,
    };
  });

  const highPriorityLeads = [...openLeads]
    .sort((a, b) => b.lead_score - a.lead_score)
    .slice(0, 5);

  const completedFollowUps = followUps.filter((f) => f.status === "completed").length;
  const openDrafts = followUps.filter(
    (f) => f.status !== "completed" && f.status !== "cancelled"
  );
  const overdueDrafts = openDrafts.filter(
    (f) => new Date(f.due_at).getTime() < nowMs
  ).length;
  const dueTodayDrafts = openDrafts.filter((f) => {
    const dueMs = new Date(f.due_at).getTime();
    return dueMs >= nowMs && dueMs <= endOfTodayMs;
  }).length;
  const upcomingDrafts = openDrafts.filter(
    (f) => new Date(f.due_at).getTime() > endOfTodayMs
  ).length;
  const dueDenominator = completedFollowUps + overdueDrafts + dueTodayDrafts;
  const completionRate =
    dueDenominator > 0 ? Math.round((completedFollowUps / dueDenominator) * 100) : null;

  // Financial Overview (Payments & Installments)
  const leadMap = new Map(leads.map((l) => [l.id, l]));
  const paymentsByLead = new Map<string, PaymentRecord[]>();
  for (const p of payments) {
    const arr = paymentsByLead.get(p.lead_id) ?? [];
    arr.push(p);
    paymentsByLead.set(p.lead_id, arr);
  }
  const installmentsByLead = new Map<string, PaymentInstallment[]>();
  for (const inst of installments) {
    const arr = installmentsByLead.get(inst.lead_id) ?? [];
    arr.push(inst);
    installmentsByLead.set(inst.lead_id, arr);
  }

  let totalDiscountsGiven = 0;
  let totalCollectedAcrossDeals = 0;
  let totalOutstandingReceivables = 0;
  const unconfirmedPaidLeads: {
    lead: Lead;
    amountCollected: number;
    finalDealValue: number;
  }[] = [];

  for (const l of leads) {
    const fin = calculateDealFinancials(
      l,
      paymentsByLead.get(l.id) ?? [],
      installmentsByLead.get(l.id) ?? [],
      nowMs
    );
    totalDiscountsGiven += fin.discountAmount;
    if (l.status === "Converted" || fin.amountCollected > 0) {
      totalCollectedAcrossDeals += fin.amountCollected;
    }
    if (l.status === "Converted") {
      totalOutstandingReceivables += fin.outstandingBalance;
    } else if (fin.amountCollected > 0 && l.status !== "Lost") {
      unconfirmedPaidLeads.push({
        lead: l,
        amountCollected: fin.amountCollected,
        finalDealValue: fin.finalDealValue,
      });
    }
  }

  const paymentMethodBreakdown = {
    Cash: 0,
    UPI: 0,
    "Bank transfer": 0,
    Card: 0,
    Other: 0,
  };
  for (const p of payments) {
    if (p.status === "paid" || p.status === "partially_paid") {
      const m = p.payment_method as keyof typeof paymentMethodBreakdown;
      if (m in paymentMethodBreakdown) {
        paymentMethodBreakdown[m] += Number(p.amount) || 0;
      } else {
        paymentMethodBreakdown.Other += Number(p.amount) || 0;
      }
    }
  }

  const todayStr = getStartOfTodayDateString(nowMs);
  const overdueInstallments = installments
    .filter((inst) => isInstallmentOverdue(inst, nowMs))
    .map((inst) => ({ ...inst, lead: leadMap.get(inst.lead_id) ?? null }))
    .sort((a, b) => a.due_date.localeCompare(b.due_date));

  const upcomingInstallments = installments
    .filter(
      (inst) =>
        inst.status !== "paid" &&
        inst.due_date >= todayStr &&
        Math.max((Number(inst.amount_due) || 0) - (Number(inst.amount_paid) || 0), 0) > 0
    )
    .map((inst) => ({ ...inst, lead: leadMap.get(inst.lead_id) ?? null }))
    .sort((a, b) => a.due_date.localeCompare(b.due_date));

  const overduePaymentAmount = overdueInstallments.reduce(
    (sum, inst) =>
      sum + Math.max((Number(inst.amount_due) || 0) - (Number(inst.amount_paid) || 0), 0),
    0
  );

  const paymentCollectionProgress =
    convertedDealValue > 0
      ? Math.min(100, Math.round((totalCollectedAcrossDeals / convertedDealValue) * 10000) / 100)
      : 0;

  // Lead Velocity Analytics
  const sevenDaysAgoMs = nowMs - 7 * 86400000;
  const fourteenDaysAgoMs = nowMs - 14 * 86400000;
  const leadsThisWeek = leads.filter(
    (l) => new Date(l.created_at).getTime() >= sevenDaysAgoMs
  ).length;
  const leadsPrevWeek = leads.filter((l) => {
    const t = new Date(l.created_at).getTime();
    return t >= fourteenDaysAgoMs && t < sevenDaysAgoMs;
  }).length;
  const velocityChangePct =
    leadsPrevWeek > 0
      ? Math.round(((leadsThisWeek - leadsPrevWeek) / leadsPrevWeek) * 100)
      : null;
  const leadsPerDay7d = Math.round((leadsThisWeek / 7) * 10) / 10;

  const firstResponseMinutes: number[] = [];
  const qualificationMinutes: number[] = [];
  const conversionHours: number[] = [];

  for (const l of leads) {
    const createdMs = new Date(l.created_at).getTime();
    if (l.last_contacted_at) {
      const diffMin = (new Date(l.last_contacted_at).getTime() - createdMs) / 60000;
      if (diffMin >= 0) firstResponseMinutes.push(diffMin);
    }

    const leadActs = activities.filter((a) => a.lead_id === l.id);
    const qualAct = leadActs.find(
      (a) =>
        a.activity_type === "telegram_lead_created" ||
        (a.activity_type === "status_changed" && a.title.includes("Qualified"))
    );
    if (qualAct) {
      const diffMin = (new Date(qualAct.created_at).getTime() - createdMs) / 60000;
      if (diffMin >= 0) qualificationMinutes.push(diffMin);
    }

    if (l.status === "Converted") {
      const convAct = leadActs.find((a) => a.activity_type === "lead_converted");
      const convMs = convAct
        ? new Date(convAct.created_at).getTime()
        : new Date(l.updated_at).getTime();
      const diffHrs = (convMs - createdMs) / 3600000;
      if (diffHrs >= 0) conversionHours.push(diffHrs);
    }
  }

  const sourcePerformance = Array.from(new Set(leads.map((l) => l.source))).map((src) => {
    const group = leads.filter((l) => l.source === src);
    const conv = group.filter((l) => l.status === "Converted");
    return {
      source: src,
      total: group.length,
      converted: conv.length,
      conversionRate: group.length > 0 ? Math.round((conv.length / group.length) * 100) : 0,
      confirmedRevenue: conv.reduce(
        (s, l) => s + (Number(l.final_deal_value ?? l.estimated_value) || 0),
        0
      ),
    };
  });

  const servicePerformance = Array.from(
    new Set(leads.map((l) => l.service_interest).filter(Boolean))
  ).map((svc) => {
    const group = leads.filter((l) => l.service_interest === svc);
    const conv = group.filter((l) => l.status === "Converted");
    return {
      service: svc,
      total: group.length,
      converted: conv.length,
      conversionRate: group.length > 0 ? Math.round((conv.length / group.length) * 100) : 0,
      confirmedRevenue: conv.reduce(
        (s, l) => s + (Number(l.final_deal_value ?? l.estimated_value) || 0),
        0
      ),
    };
  });

  return {
    totalLeads: leads.length,
    openLeadsCount: openLeads.length,
    hotLeadsCount: hotLeads.length,
    convertedCount: convertedLeads.length,
    lostCount: lostLeads.length,
    openPipelineValue,
    convertedDealValue,
    lostPipelineValue,
    atRiskPipelineValue,
    followUpsDueCount: dueFollowUpLeads.length,
    overdueFollowUpsCount: overdueFollowUps.length,
    dueTodayFollowUpsCount: dueTodayFollowUps.length,
    upcomingFollowUpsCount: upcomingFollowUpLeads.length,
    leakageLeads,
    upcomingFollowUpLeads,
    dueFollowUpLeads,
    highPriorityLeads,
    statusData,
    sourceData,
    bandData,
    funnelSteps,
    weeklyData,
    acquisitionData,
    followUpPerformance: {
      completed: completedFollowUps,
      overdue: overdueDrafts,
      dueToday: dueTodayDrafts,
      upcoming: upcomingDrafts,
      dueDenominator,
      completionRate,
      total: followUps.length,
    },
    financialOverview: {
      confirmedDealValue: convertedDealValue,
      amountCollected: totalCollectedAcrossDeals,
      outstandingBalance: totalOutstandingReceivables,
      overduePaymentAmount,
      totalDiscountsGiven,
      paymentCollectionProgress,
      paymentMethodBreakdown,
      unconfirmedPaidLeads,
      overdueInstallments,
      upcomingInstallments,
    },
    velocityMetrics: {
      leadsThisWeek,
      leadsPrevWeek,
      velocityChangePct,
      leadsPerDay7d,
      medianFirstResponseMinutes: computeMedian(firstResponseMinutes),
      medianQualificationMinutes: computeMedian(qualificationMinutes),
      avgConversionHours:
        conversionHours.length > 0
          ? Math.round(
              (conversionHours.reduce((a, b) => a + b, 0) / conversionHours.length) * 10
            ) / 10
          : null,
      sourcePerformance,
      servicePerformance,
    },
  };
}

export interface LiveMetricsPayload {
  metrics: RevenueAndPipelineMetrics;
  activities: LeadActivity[];
  currency: string;
  businessName: string;
  updatedAt: string;
}
