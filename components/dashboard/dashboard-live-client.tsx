"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Flame,
  Radar,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatRelativeTime } from "@/lib/utils";
import {
  StatusDistributionChart,
  WeeklyTrendsChart,
} from "@/components/dashboard/dashboard-charts";
import { LoadDemoButton } from "@/components/dashboard/load-demo-button";
import { ConvertLeadModal } from "@/components/leads/convert-lead-modal";
import type { LiveMetricsPayload } from "@/lib/metrics/revenue";
import type { Lead } from "@/types/database";

export function DashboardLiveClient({
  initialData,
  isJudgeDemo = false,
}: {
  initialData: LiveMetricsPayload;
  isJudgeDemo?: boolean;
}) {
  const [data, setData] = useState<LiveMetricsPayload>(initialData);
  const [convertingLead, setConvertingLead] = useState<Lead | null>(null);

  const fetchMetrics = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard/metrics", { cache: "no-store" });
      if (res.ok) {
        const next = (await res.json()) as LiveMetricsPayload;
        setData(next);
      }
    } catch {
      // Ignore transient network errors during background sync
    }
  }, []);

  useEffect(() => {
    const interval = setInterval(fetchMetrics, 5000);
    const onFocus = () => fetchMetrics();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [fetchMetrics]);

  const { metrics, activities, currency, businessName } = data;

  return (
    <div className="space-y-6">
      {isJudgeDemo && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#14B8A6]/40 bg-teal-50/70 px-4 py-3 text-sm text-teal-950">
          <div>
            <span className="font-semibold">
              Hackathon Judge Demo Workspace — {businessName}
            </span>
            <span className="ml-2 text-xs text-teal-800">
              Synthetic demonstration records are clearly labelled (Sample). You can restore
              the initial dataset anytime in Settings.
            </span>
          </div>
          <Link
            href="/app/settings"
            className="rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-50"
          >
            Settings &amp; Restore Demo
          </Link>
        </div>
      )}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#101828]">
            Business Overview
          </h1>
          <p className="text-sm text-[#667085]">
            Live pipeline intelligence, revenue leakage radar, and lead velocity for{" "}
            <span className="font-medium text-[#101828]">{businessName}</span>.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {metrics.totalLeads === 0 && <LoadDemoButton label="Load CoolCare Demo Leads" />}
          <Link
            href="/app/inbox"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-4 py-2 text-sm font-medium text-white hover:bg-[#0D9488] transition-colors"
          >
            Open Unified Inbox
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#667085]">Total Leads</span>
              <Users className="h-4 w-4 text-[#14B8A6]" />
            </div>
            <p className="mt-2 text-3xl font-bold text-[#101828]">{metrics.totalLeads}</p>
            <p className="mt-1 text-xs text-[#667085]">
              {metrics.openLeadsCount} open · {metrics.convertedCount} converted
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#667085]">Hot Leads</span>
              <Flame className="h-4 w-4 text-rose-500" />
            </div>
            <p className="mt-2 text-3xl font-bold text-[#101828]">{metrics.hotLeadsCount}</p>
            <p className="mt-1 text-xs text-rose-600 font-medium">Score 75–100</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#667085]">Follow-ups Due</span>
              <Clock className="h-4 w-4 text-amber-500" />
            </div>
            <p className="mt-2 text-3xl font-bold text-[#101828]">{metrics.followUpsDueCount}</p>
            <p className="mt-1 text-xs text-amber-700 font-medium">
              {metrics.overdueFollowUpsCount} overdue · {metrics.dueTodayFollowUpsCount} due today
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#667085]">Upcoming Follow-ups</span>
              <CalendarClock className="h-4 w-4 text-[#14B8A6]" />
            </div>
            <p className="mt-2 text-3xl font-bold text-[#101828]">
              {metrics.upcomingFollowUpsCount}
            </p>
            <p className="mt-1 text-xs text-[#667085]">Scheduled after today</p>
          </CardContent>
        </Card>
      </div>

      {/* Explicit Revenue Distinction Row */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="border-teal-200/80">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-teal-800">
                Open Pipeline (Estimated)
              </span>
              <Wallet className="h-4 w-4 text-[#14B8A6]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#101828]">
              {formatCurrency(metrics.openPipelineValue, currency)}
            </p>
            <p className="mt-1 text-xs text-[#667085]">
              Estimated potential value of {metrics.openLeadsCount} open leads (New, Contacted, Qualified)
            </p>
          </CardContent>
        </Card>

        <Card className="border-emerald-200/80">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-800">
                Converted Revenue (Confirmed)
              </span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-700">
              {formatCurrency(metrics.convertedDealValue, currency)}
            </p>
            <p className="mt-1 text-xs text-[#667085]">
              Owner-confirmed deals only ({metrics.convertedCount} converted)
            </p>
          </CardContent>
        </Card>

        <Card className="border-rose-200/80">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-rose-800">
                Potential Pipeline at Risk (Estimated)
              </span>
              <AlertTriangle className="h-4 w-4 text-rose-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-rose-700">
              {formatCurrency(metrics.atRiskPipelineValue, currency)}
            </p>
            <p className="mt-1 text-xs text-[#667085]">
              High-score open leads with overdue follow-up deadlines ({metrics.leakageLeads.length} leads)
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Financial Overview Section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <div>
            <CardTitle className="text-base">Financial Overview</CardTitle>
            <CardDescription>
              Confirmed deal revenue, actual money collected, receivables, and overdue installments
            </CardDescription>
          </div>
          <Badge variant="teal">
            {metrics.financialOverview.paymentCollectionProgress}% Collected
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3.5">
              <p className="text-xs text-[#667085]">Confirmed Deal Value</p>
              <p className="mt-1 text-xl font-bold text-[#101828]">
                {formatCurrency(metrics.financialOverview.confirmedDealValue, currency)}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
              <p className="text-xs text-emerald-800">Amount Collected</p>
              <p className="mt-1 text-xl font-bold text-emerald-700">
                {formatCurrency(metrics.financialOverview.amountCollected, currency)}
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3.5">
              <p className="text-xs text-[#667085]">Outstanding Balance</p>
              <p className="mt-1 text-xl font-bold text-[#101828]">
                {formatCurrency(metrics.financialOverview.outstandingBalance, currency)}
              </p>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5">
              <p className="text-xs text-rose-800">Overdue Payment Amount</p>
              <p className="mt-1 text-xl font-bold text-rose-700">
                {formatCurrency(metrics.financialOverview.overduePaymentAmount, currency)}
              </p>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs font-medium mb-1.5">
              <span className="text-[#344054]">Payment Collection Progress</span>
              <span className="text-[#101828]">
                {metrics.financialOverview.paymentCollectionProgress}%
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-[#F2F4F7] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#14B8A6] to-[#10B981] transition-all"
                style={{ width: `${metrics.financialOverview.paymentCollectionProgress}%` }}
              />
            </div>
            <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#475467]">
              <span>
                Cash:{" "}
                <strong className="text-[#101828]">
                  {formatCurrency(metrics.financialOverview.paymentMethodBreakdown.Cash, currency)}
                </strong>
              </span>
              <span>
                UPI:{" "}
                <strong className="text-[#101828]">
                  {formatCurrency(metrics.financialOverview.paymentMethodBreakdown.UPI, currency)}
                </strong>
              </span>
              {metrics.financialOverview.paymentMethodBreakdown["Bank transfer"] > 0 && (
                <span>
                  Bank:{" "}
                  <strong className="text-[#101828]">
                    {formatCurrency(
                      metrics.financialOverview.paymentMethodBreakdown["Bank transfer"],
                      currency
                    )}
                  </strong>
                </span>
              )}
              <span>
                Total Collected:{" "}
                <strong className="text-emerald-700">
                  {formatCurrency(metrics.financialOverview.amountCollected, currency)}
                </strong>
              </span>
              <span>
                Outstanding:{" "}
                <strong className="text-[#101828]">
                  {formatCurrency(metrics.financialOverview.outstandingBalance, currency)}
                </strong>
              </span>
            </div>
          </div>

          {metrics.financialOverview.unconfirmedPaidLeads.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-amber-900">
                  Payments Recorded Against Unconfirmed Deals (Owner Confirmation Required)
                </p>
                <Badge variant="warning">
                  {metrics.financialOverview.unconfirmedPaidLeads.length} Action Needed
                </Badge>
              </div>
              {metrics.financialOverview.unconfirmedPaidLeads.map((item) => (
                <div
                  key={item.lead.id}
                  className="flex flex-col justify-between gap-2 rounded-lg border border-amber-200 bg-white p-3 text-xs sm:flex-row sm:items-center"
                >
                  <div>
                    <Link
                      href={`/app/leads/${item.lead.id}`}
                      className="font-semibold text-[#101828] hover:text-[#14B8A6]"
                    >
                      {item.lead.full_name}
                    </Link>{" "}
                    <span className="text-[#667085]">
                      ({item.lead.service_interest}) — Status: {item.lead.status}
                    </span>
                    <p className="text-[#475467] mt-0.5">
                      Collected:{" "}
                      <strong>{formatCurrency(item.amountCollected, currency)}</strong> · Agreed
                      Deal: <strong>{formatCurrency(item.finalDealValue, currency)}</strong>
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() => setConvertingLead(item.lead)}
                  >
                    Confirm &amp; Convert Deal
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Revenue Leakage Radar */}
      <Card className="border-rose-200/80">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Radar className="h-5 w-5 text-rose-500" />
              Revenue Leakage Radar
            </CardTitle>
            <CardDescription>
              Hot open leads (score 75+) whose follow-up deadline has passed.
            </CardDescription>
          </div>
          <Badge variant="hot">{metrics.leakageLeads.length} At Risk</Badge>
        </CardHeader>
        <CardContent>
          {metrics.leakageLeads.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E4E7EC] bg-[#F9FAFB] p-6 text-center text-sm text-[#667085]">
              No overdue high-score leads right now. Great job staying on top of follow-ups!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E4E7EC] text-xs font-medium text-[#667085]">
                    <th className="pb-2.5 pr-4">Customer</th>
                    <th className="pb-2.5 pr-4">Score</th>
                    <th className="pb-2.5 pr-4">Est. Value</th>
                    <th className="pb-2.5 pr-4">Overdue</th>
                    <th className="pb-2.5">Recommended Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F4F7]">
                  {metrics.leakageLeads.map((lead) => (
                    <tr key={lead.id} className="hover:bg-[#F9FAFB]">
                      <td className="py-3 pr-4 font-medium text-[#101828]">
                        <Link href={`/app/leads/${lead.id}`} className="hover:text-[#14B8A6]">
                          {lead.full_name}
                        </Link>
                        <div className="text-xs text-[#667085]">{lead.service_interest}</div>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant="hot">{lead.lead_score} / 100</Badge>
                      </td>
                      <td className="py-3 pr-4 font-medium">
                        {formatCurrency(lead.estimated_value, currency)}
                      </td>
                      <td className="py-3 pr-4 text-rose-600 font-medium">
                        {formatRelativeTime(lead.next_follow_up_at)}
                      </td>
                      <td className="py-3 text-[#475467] max-w-xs truncate">
                        {lead.recommended_action || "Follow up immediately"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Charts Row: Weekly Trends + Status Distribution */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#14B8A6]" />
              Weekly Lead Trends
            </CardTitle>
            <CardDescription>New leads captured over the last 7 days</CardDescription>
          </CardHeader>
          <CardContent>
            <WeeklyTrendsChart data={metrics.weeklyData} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Lead Status Distribution</CardTitle>
            <CardDescription>Current pipeline stages across all leads</CardDescription>
          </CardHeader>
          <CardContent>
            <StatusDistributionChart data={metrics.statusData} />
          </CardContent>
        </Card>
      </div>

      {/* Funnel + High Priority Leads + Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Lead Conversion Funnel</CardTitle>
            <CardDescription>Stage-by-stage progression</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {metrics.funnelSteps.map((step) => {
              const pct =
                metrics.totalLeads > 0 ? Math.round((step.count / metrics.totalLeads) * 100) : 0;
              return (
                <div key={step.label}>
                  <div className="flex justify-between text-xs font-medium mb-1">
                    <span className="text-[#344054]">{step.label}</span>
                    <span className="text-[#101828]">
                      {step.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#F2F4F7] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#14B8A6] to-[#22D3EE]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>High Priority Leads</CardTitle>
              <CardDescription>Top-scored open opportunities</CardDescription>
            </div>
            <Link href="/app/leads" className="text-xs font-semibold text-[#14B8A6] hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {metrics.highPriorityLeads.length === 0 ? (
              <p className="text-sm text-[#667085]">No open leads yet.</p>
            ) : (
              metrics.highPriorityLeads.map((lead) => (
                <Link
                  key={lead.id}
                  href={`/app/leads/${lead.id}`}
                  className="flex items-center justify-between rounded-xl border border-[#F2F4F7] p-3 hover:bg-[#F9FAFB] transition-colors"
                >
                  <div className="min-w-0 pr-2">
                    <p className="text-sm font-medium text-[#101828] truncate">{lead.full_name}</p>
                    <p className="text-xs text-[#667085] truncate">{lead.service_interest}</p>
                  </div>
                  <Badge
                    variant={
                      lead.score_band === "Hot"
                        ? "hot"
                        : lead.score_band === "Warm"
                        ? "warm"
                        : "cold"
                    }
                  >
                    {lead.lead_score}
                  </Badge>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>Latest automated &amp; owner actions</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {activities.length === 0 ? (
              <p className="text-sm text-[#667085]">No recorded activities yet.</p>
            ) : (
              activities.map((act) => (
                <div key={act.id} className="border-l-2 border-[#14B8A6] pl-3 py-0.5">
                  <p className="text-xs font-semibold text-[#101828]">{act.title}</p>
                  {act.description && (
                    <p className="text-xs text-[#667085] line-clamp-1">{act.description}</p>
                  )}
                  <p className="text-[11px] text-[#98A2B3] mt-0.5">
                    {formatRelativeTime(act.created_at)}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {convertingLead && (
        <ConvertLeadModal
          lead={convertingLead}
          currency={currency}
          onClose={() => setConvertingLead(null)}
          onConverted={() => {
            setConvertingLead(null);
            fetchMetrics();
          }}
        />
      )}
    </div>
  );
}
