"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/utils";
import {
  AcquisitionLineChart,
  BreakdownBarChart,
  ScoreBandPieChart,
} from "@/components/analytics/analytics-charts";
import type { LiveMetricsPayload } from "@/lib/metrics/revenue";

export function AnalyticsLiveClient({ initialData }: { initialData: LiveMetricsPayload }) {
  const [data, setData] = useState<LiveMetricsPayload>(initialData);

  const fetchMetrics = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard/metrics", { cache: "no-store" });
      if (res.ok) {
        setData((await res.json()) as LiveMetricsPayload);
      }
    } catch {
      // Ignore transient polling errors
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

  const { metrics, currency } = data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#101828]">Business Analytics</h1>
        <p className="text-sm text-[#667085]">
          Live metrics computed from Supabase with clear separation between estimated pipeline, confirmed revenue, and revenue at risk.
        </p>
      </div>

      {/* Financial & Pipeline Separation Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Card className="border-teal-200/80">
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-teal-800">Estimated Open Pipeline</p>
            <p className="mt-1 text-xl font-bold text-[#101828]">
              {formatCurrency(metrics.openPipelineValue, currency)}
            </p>
            <p className="text-[11px] text-[#667085] mt-0.5">
              {metrics.openLeadsCount} open leads
            </p>
          </CardContent>
        </Card>

        <Card className="border-emerald-200/80">
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-emerald-800">Confirmed Deal Value</p>
            <p className="mt-1 text-xl font-bold text-[#101828]">
              {formatCurrency(metrics.financialOverview.confirmedDealValue, currency)}
            </p>
            <p className="text-[11px] text-[#667085] mt-0.5">
              {metrics.convertedCount} converted deals
            </p>
          </CardContent>
        </Card>

        <Card className="border-emerald-300">
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-emerald-800">Amount Collected</p>
            <p className="mt-1 text-xl font-bold text-emerald-600">
              {formatCurrency(metrics.financialOverview.amountCollected, currency)}
            </p>
            <p className="text-[11px] text-[#667085] mt-0.5">
              {metrics.financialOverview.paymentCollectionProgress}% of confirmed
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-[#344054]">Outstanding Receivables</p>
            <p className="mt-1 text-xl font-bold text-[#101828]">
              {formatCurrency(metrics.financialOverview.outstandingBalance, currency)}
            </p>
            <p className="text-[11px] text-[#667085] mt-0.5">Unpaid confirmed balance</p>
          </CardContent>
        </Card>

        <Card className="border-rose-200/80">
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-rose-800">Overdue Payments</p>
            <p className="mt-1 text-xl font-bold text-rose-600">
              {formatCurrency(metrics.financialOverview.overduePaymentAmount, currency)}
            </p>
            <p className="text-[11px] text-[#667085] mt-0.5">
              {metrics.financialOverview.overdueInstallments.length} overdue installments
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-[#344054]">Total Discounts Given</p>
            <p className="mt-1 text-xl font-bold text-[#101828]">
              {formatCurrency(metrics.financialOverview.totalDiscountsGiven, currency)}
            </p>
            <p className="text-[11px] text-[#667085] mt-0.5">Quoted minus final agreed</p>
          </CardContent>
        </Card>
      </div>

      {/* Follow-up Completion + Payment Collection Progress */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-[#667085]">Follow-up Completion</p>
            {metrics.followUpPerformance.completionRate === null ? (
              <p className="mt-1 text-lg font-bold text-[#101828]">No follow-ups due yet</p>
            ) : (
              <>
                <p className="mt-1 text-2xl font-bold text-[#101828]">
                  {metrics.followUpPerformance.completionRate}%
                </p>
                <p className="text-xs font-medium text-[#344054] mt-0.5">
                  {metrics.followUpPerformance.completionRate}% —{" "}
                  {metrics.followUpPerformance.completed} of{" "}
                  {metrics.followUpPerformance.dueDenominator} due follow-ups completed
                </p>
              </>
            )}
            <p className="text-[11px] text-[#667085] mt-1">
              {metrics.followUpPerformance.overdue} overdue ·{" "}
              {metrics.followUpPerformance.dueToday} due today ·{" "}
              {metrics.followUpPerformance.upcoming} upcoming
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[#667085]">Payment Collection Progress</p>
              <Badge variant="teal">
                {metrics.financialOverview.paymentCollectionProgress}%
              </Badge>
            </div>
            <p className="mt-1 text-lg font-bold text-[#101828]">
              {formatCurrency(metrics.financialOverview.amountCollected, currency)} collected of{" "}
              {formatCurrency(metrics.financialOverview.confirmedDealValue, currency)}
            </p>
            <div className="mt-3 h-2.5 w-full rounded-full bg-[#F2F4F7] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#14B8A6] to-[#10B981]"
                style={{ width: `${metrics.financialOverview.paymentCollectionProgress}%` }}
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#475467]">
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
              <span>
                Outstanding:{" "}
                <strong className="text-[#101828]">
                  {formatCurrency(metrics.financialOverview.outstandingBalance, currency)}
                </strong>
              </span>
            </div>
            <p className="text-[11px] text-[#667085] mt-1.5">
              Only owner-confirmed or verified gateway payments count as collected.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Lead Acquisition Trends</CardTitle>
            <CardDescription>Daily leads over the past 10 days</CardDescription>
          </CardHeader>
          <CardContent>
            <AcquisitionLineChart data={metrics.acquisitionData} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Leads by Source</CardTitle>
            <CardDescription>Telegram vs manual, CSV, and website</CardDescription>
          </CardHeader>
          <CardContent>
            <BreakdownBarChart data={metrics.sourceData} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Leads by Status</CardTitle>
            <CardDescription>Pipeline distribution</CardDescription>
          </CardHeader>
          <CardContent>
            <BreakdownBarChart
              data={metrics.statusData.map((s) => ({ name: s.status, count: s.count }))}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Hot / Warm / Cold Distribution</CardTitle>
            <CardDescription>100-point AI score bands</CardDescription>
          </CardHeader>
          <CardContent>
            <ScoreBandPieChart data={metrics.bandData} />
            <div className="flex justify-center gap-6 text-xs mt-2">
              {metrics.bandData.map((b) => (
                <span key={b.name} className="flex items-center gap-1.5 font-medium">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: b.color }} />
                  {b.name}: {b.value}
                </span>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Overdue & Upcoming Installments (Separate from Follow-up Deadlines) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-rose-200/80">
          <CardHeader>
            <CardTitle>Overdue Installments</CardTitle>
            <CardDescription>Unpaid installment portions past their due date</CardDescription>
          </CardHeader>
          <CardContent>
            {metrics.financialOverview.overdueInstallments.length === 0 ? (
              <p className="text-xs text-[#667085]">No overdue installments.</p>
            ) : (
              <div className="space-y-2.5">
                {metrics.financialOverview.overdueInstallments.map((inst) => (
                  <Link
                    key={inst.id}
                    href={`/app/leads/${inst.lead_id}`}
                    className="flex items-center justify-between rounded-xl border border-rose-100 bg-rose-50/40 p-3 text-xs hover:bg-rose-50"
                  >
                    <div>
                      <p className="font-semibold text-[#101828]">
                        {inst.lead?.full_name || "Customer"} · Installment #{inst.installment_number}
                      </p>
                      <p className="text-[#667085]">Due {inst.due_date}</p>
                    </div>
                    <span className="font-bold text-rose-700">
                      {formatCurrency(
                        Math.max(inst.amount_due - inst.amount_paid, 0),
                        currency
                      )}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Upcoming Installments</CardTitle>
            <CardDescription>Scheduled future payments (not counted as overdue)</CardDescription>
          </CardHeader>
          <CardContent>
            {metrics.financialOverview.upcomingInstallments.length === 0 ? (
              <p className="text-xs text-[#667085]">No upcoming installments scheduled.</p>
            ) : (
              <div className="space-y-2.5">
                {metrics.financialOverview.upcomingInstallments.map((inst) => (
                  <Link
                    key={inst.id}
                    href={`/app/leads/${inst.lead_id}`}
                    className="flex items-center justify-between rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3 text-xs hover:bg-white"
                  >
                    <div>
                      <p className="font-semibold text-[#101828]">
                        {inst.lead?.full_name || "Customer"} · Installment #{inst.installment_number}
                      </p>
                      <p className="text-[#667085]">Due {inst.due_date}</p>
                    </div>
                    <span className="font-semibold text-[#101828]">
                      {formatCurrency(
                        Math.max(inst.amount_due - inst.amount_paid, 0),
                        currency
                      )}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Lead Velocity Analytics */}
      <Card>
        <CardHeader>
          <CardTitle>Lead Velocity &amp; Response Performance</CardTitle>
          <CardDescription>
            Computed from actual Supabase lead and activity timestamps (missing timestamps are not fabricated).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 text-xs">
            <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3.5">
              <p className="text-[#667085]">Leads (Last 7d)</p>
              <p className="mt-1 text-xl font-bold text-[#101828]">
                {metrics.velocityMetrics.leadsThisWeek}
              </p>
              <p className="text-[11px] text-[#667085]">
                {metrics.velocityMetrics.leadsPerDay7d}/day avg
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3.5">
              <p className="text-[#667085]">Velocity vs Prev 7d</p>
              <p className="mt-1 text-xl font-bold text-[#101828]">
                {metrics.velocityMetrics.velocityChangePct === null
                  ? "N/A"
                  : `${metrics.velocityMetrics.velocityChangePct > 0 ? "+" : ""}${metrics.velocityMetrics.velocityChangePct}%`}
              </p>
              <p className="text-[11px] text-[#667085]">
                Prev 7d: {metrics.velocityMetrics.leadsPrevWeek} leads
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3.5">
              <p className="text-[#667085]">Median First Response</p>
              <p className="mt-1 text-xl font-bold text-[#101828]">
                {metrics.velocityMetrics.medianFirstResponseMinutes === null
                  ? "No data yet"
                  : `${metrics.velocityMetrics.medianFirstResponseMinutes}m`}
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3.5">
              <p className="text-[#667085]">Median Qualification</p>
              <p className="mt-1 text-xl font-bold text-[#101828]">
                {metrics.velocityMetrics.medianQualificationMinutes === null
                  ? "No data yet"
                  : `${metrics.velocityMetrics.medianQualificationMinutes}m`}
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3.5">
              <p className="text-[#667085]">Avg Conversion Time</p>
              <p className="mt-1 text-xl font-bold text-[#101828]">
                {metrics.velocityMetrics.avgConversionHours === null
                  ? "No data yet"
                  : `${metrics.velocityMetrics.avgConversionHours}h`}
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <h4 className="text-xs font-semibold text-[#101828] mb-2">
                Source Performance (Confirmed Revenue Only)
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E4E7EC] text-[#667085]">
                      <th className="pb-2 pr-3">Source</th>
                      <th className="pb-2 pr-3">Leads</th>
                      <th className="pb-2 pr-3">Conv. Rate</th>
                      <th className="pb-2">Confirmed Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F4F7]">
                    {metrics.velocityMetrics.sourcePerformance.map((s) => (
                      <tr key={s.source}>
                        <td className="py-2 pr-3 font-medium capitalize">{s.source}</td>
                        <td className="py-2 pr-3">{s.total}</td>
                        <td className="py-2 pr-3">{s.conversionRate}%</td>
                        <td className="py-2 font-semibold">
                          {formatCurrency(s.confirmedRevenue, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-[#101828] mb-2">
                Service-Category Performance (Confirmed Revenue Only)
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E4E7EC] text-[#667085]">
                      <th className="pb-2 pr-3">Service</th>
                      <th className="pb-2 pr-3">Leads</th>
                      <th className="pb-2 pr-3">Conv. Rate</th>
                      <th className="pb-2">Confirmed Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F4F7]">
                    {metrics.velocityMetrics.servicePerformance.map((svc) => (
                      <tr key={svc.service}>
                        <td className="py-2 pr-3 font-medium">{svc.service}</td>
                        <td className="py-2 pr-3">{svc.total}</td>
                        <td className="py-2 pr-3">{svc.conversionRate}%</td>
                        <td className="py-2 font-semibold">
                          {formatCurrency(svc.confirmedRevenue, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Lost Value &amp; Conversion Summary</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-[#475467]">
          Total Lost Pipeline Value:{" "}
          <strong className="text-[#101828]">
            {formatCurrency(metrics.lostPipelineValue, currency)}
          </strong>
          . Confirmed Conversion Rate:{" "}
          <strong className="text-[#101828]">
            {metrics.totalLeads > 0
              ? `${Math.round((metrics.convertedCount / metrics.totalLeads) * 100)}%`
              : "0%"}
          </strong>
          .
        </CardContent>
      </Card>
    </div>
  );
}
