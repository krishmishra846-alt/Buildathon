"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquare,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { ConvertLeadModal } from "@/components/leads/convert-lead-modal";
import { LeadFinancialPanel } from "@/components/leads/lead-financial-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, Textarea } from "@/components/ui/input";
import { formatCurrency, formatDateTime, formatRelativeTime } from "@/lib/utils";
import type {
  BusinessPaymentSettings,
  Conversation,
  DealThankYouLog,
  FollowUpDraft,
  Lead,
  LeadActivity,
  LeadStatus,
  PaymentAuditLog,
  PaymentInstallment,
  PaymentRecord,
  PaymentReminderLog,
  PaymentVerificationRequest,
} from "@/types/database";

const STAGES: LeadStatus[] = ["New", "Contacted", "Qualified", "Converted", "Lost"];

export function LeadDetailClient({
  lead: initialLead,
  currency,
  businessName = "",
  activities: initialActivities,
  conversation,
  followUps: initialFollowUps,
  initialPayments = [],
  initialInstallments = [],
  initialReminderLogs = [],
  initialVerifications = [],
  thankYouLog = null,
  paymentSettings = null,
  initialAuditLogs = [],
}: {
  lead: Lead;
  currency: string;
  businessName?: string;
  activities: LeadActivity[];
  conversation: Conversation | null;
  followUps: FollowUpDraft[];
  initialPayments?: PaymentRecord[];
  initialInstallments?: PaymentInstallment[];
  initialReminderLogs?: PaymentReminderLog[];
  initialVerifications?: PaymentVerificationRequest[];
  thankYouLog?: DealThankYouLog | null;
  paymentSettings?: BusinessPaymentSettings | null;
  initialAuditLogs?: PaymentAuditLog[];
}) {
  const router = useRouter();
  const [lead, setLead] = useState<Lead>(initialLead);
  const [activities, setActivities] = useState<LeadActivity[]>(initialActivities);
  const [followUps, setFollowUps] = useState<FollowUpDraft[]>(initialFollowUps);
  const [noteText, setNoteText] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showConvertModal, setShowConvertModal] = useState(false);

  const breakdown = lead.score_breakdown ?? {
    purchase_intent: 0,
    urgency: 0,
    budget_fit: 0,
    engagement: 0,
    information_completeness: 0,
  };

  async function handleStatusChange(newStatus: LeadStatus) {
    if (newStatus === "Converted" && lead.status !== "Converted") {
      setShowConvertModal(true);
      return;
    }
    setBusyAction("status");
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (res.ok && data.lead) {
        setLead(data.lead);
        setToast(`Status updated to ${newStatus}`);
        router.refresh();
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRecalculate() {
    setBusyAction("score");
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recalculate: true }),
      });
      const data = await res.json();
      if (res.ok && data.lead) {
        setLead(data.lead);
        setToast(`Score recalculated: ${data.lead.lead_score}/100`);
        router.refresh();
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleGenerateFollowUp() {
    setBusyAction("followup");
    try {
      const res = await fetch(`/api/leads/${lead.id}/follow-up`, { method: "POST" });
      const data = await res.json();
      if (res.ok && data.draft) {
        setFollowUps((prev) => [data.draft, ...prev]);
        setToast("Personalized follow-up drafted!");
        router.refresh();
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteText.trim()) return;
    setBusyAction("note");
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notes: lead.notes ? `${lead.notes}\n• ${noteText.trim()}` : noteText.trim(),
          noteText: noteText.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.lead) {
        setLead(data.lead);
        setActivities((prev) => [
          {
            id: crypto.randomUUID(),
            business_id: lead.business_id,
            lead_id: lead.id,
            activity_type: "note_added",
            title: "Owner note added",
            description: noteText.trim(),
            metadata: {},
            created_at: new Date().toISOString(),
          },
          ...prev,
        ]);
        setNoteText("");
        setToast("Note saved");
      }
    } finally {
      setBusyAction(null);
    }
  }

  const scoreMetrics = [
    { label: "Purchase Intent", value: breakdown.purchase_intent ?? 0, max: 30 },
    { label: "Urgency", value: breakdown.urgency ?? 0, max: 20 },
    { label: "Budget Fit", value: breakdown.budget_fit ?? 0, max: 20 },
    { label: "Engagement", value: breakdown.engagement ?? 0, max: 20 },
    { label: "Completeness", value: breakdown.information_completeness ?? 0, max: 10 },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            href="/app/leads"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#667085] hover:text-[#101828]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Leads
          </Link>
          <div className="mt-1 flex items-center gap-3">
            <h1 className="text-2xl font-bold text-[#101828]">{lead.full_name}</h1>
            <Badge
              variant={
                lead.score_band === "Hot"
                  ? "hot"
                  : lead.score_band === "Warm"
                  ? "warm"
                  : "cold"
              }
            >
              {lead.lead_score} / 100 · {lead.score_band}
            </Badge>
          </div>
          <p className="text-sm text-[#667085]">{lead.service_interest}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={lead.status}
            onChange={(e) => handleStatusChange(e.target.value as LeadStatus)}
            className="w-36"
          >
            {STAGES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </Select>

          <Button
            variant="outline"
            size="sm"
            onClick={handleRecalculate}
            disabled={busyAction === "score"}
          >
            {busyAction === "score" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Recalculate Score
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={handleGenerateFollowUp}
            disabled={busyAction === "followup"}
          >
            {busyAction === "followup" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Generate Follow-up
          </Button>

          {lead.status !== "Converted" && (
            <Button
              variant="default"
              size="sm"
              onClick={() => setShowConvertModal(true)}
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-[#22D3EE]" />
              Convert Lead
            </Button>
          )}

          {conversation && (
            <Link
              href={`/app/inbox?conversationId=${conversation.id}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#101828] px-3 py-2 text-xs font-medium text-white hover:bg-[#1D2939]"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Open Conversation
            </Link>
          )}
        </div>
      </div>

      {toast && (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-sm text-teal-800">
          {toast}
        </div>
      )}

      <LeadFinancialPanel
        lead={lead}
        currency={currency}
        businessName={businessName}
        initialPayments={initialPayments}
        initialInstallments={initialInstallments}
        initialReminderLogs={initialReminderLogs}
        initialVerifications={initialVerifications}
        thankYouLog={thankYouLog}
        paymentSettings={paymentSettings}
        initialAuditLogs={initialAuditLogs}
        onLeadUpdated={(updated) => setLead(updated)}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Details + AI Summary + Notes */}
        <div className="lg:col-span-7 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Customer &amp; Enquiry Details</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 text-sm">
              <div>
                <p className="text-xs text-[#667085]">Source</p>
                <p className="font-medium capitalize">{lead.source}</p>
              </div>
              <div>
                <p className="text-xs text-[#667085]">Estimated Value</p>
                <p className="font-medium">{formatCurrency(lead.estimated_value, currency)}</p>
              </div>
              <div>
                <p className="text-xs text-[#667085]">Phone</p>
                <p className="font-medium">{lead.phone || "Not provided"}</p>
              </div>
              <div>
                <p className="text-xs text-[#667085]">Telegram</p>
                <p className="font-medium">
                  {lead.telegram_username ? `@${lead.telegram_username}` : "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#667085]">Location</p>
                <p className="font-medium">{lead.location || "—"}</p>
              </div>
              <div>
                <p className="text-xs text-[#667085]">Urgency / Next Follow-up</p>
                <p className="font-medium">
                  {lead.urgency || "—"} · {formatRelativeTime(lead.next_follow_up_at)}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs text-[#667085]">Enquiry Notes</p>
                <p className="mt-1 whitespace-pre-line text-[#344054]">
                  {lead.notes || "No notes yet."}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>AI Summary &amp; Recommended Action</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="rounded-xl bg-[#F9FAFB] p-3.5 border border-[#E4E7EC]">
                <p className="text-xs font-semibold text-[#667085]">AI Summary</p>
                <p className="mt-1 text-[#101828]">
                  {lead.ai_summary || "No AI summary generated yet."}
                </p>
              </div>
              <div className="rounded-xl bg-teal-50/60 p-3.5 border border-teal-200">
                <p className="text-xs font-semibold text-teal-800">Recommended Next Action</p>
                <p className="mt-1 text-teal-950">
                  {lead.recommended_action || "Follow up with customer to confirm requirements."}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Add Internal Note</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddNote} className="space-y-3">
                <Textarea
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Log a call outcome, site visit detail, or quote sent..."
                />
                <Button type="submit" size="sm" disabled={busyAction === "note"}>
                  Save Note
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Right: Score Breakdown + Follow-ups + Activity Timeline */}
        <div className="lg:col-span-5 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Explainable Score Breakdown</CardTitle>
              <CardDescription>
                100-point heuristic &amp; AI signal model (not a statistical conversion predictor)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {scoreMetrics.map((m) => (
                <div key={m.label}>
                  <div className="flex justify-between text-xs font-medium mb-1">
                    <span className="text-[#344054]">{m.label}</span>
                    <span className="text-[#101828]">
                      {m.value} / {m.max}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#F2F4F7] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#14B8A6]"
                      style={{ width: `${Math.round((m.value / m.max) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}

              {breakdown.evidence && breakdown.evidence.length > 0 && (
                <div className="mt-4 pt-3 border-t border-[#F2F4F7]">
                  <p className="text-xs font-semibold text-[#667085] mb-1.5">Supporting Evidence</p>
                  <ul className="space-y-1 text-xs text-[#475467]">
                    {breakdown.evidence.map((ev, i) => (
                      <li key={i}>• {ev}</li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#14B8A6]" />
                Follow-up History ({followUps.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {followUps.length === 0 ? (
                <p className="text-xs text-[#667085]">
                  No follow-ups drafted yet. Click &ldquo;Generate Follow-up&rdquo; above.
                </p>
              ) : (
                followUps.map((f) => (
                  <div key={f.id} className="rounded-xl border border-[#E4E7EC] p-3 text-xs">
                    <div className="flex items-center justify-between mb-1">
                      <Badge>{f.status}</Badge>
                      <span className="text-[#667085]">{formatDateTime(f.due_at)}</span>
                    </div>
                    <p className="text-[#344054]">{f.message_text}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Activity Timeline</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {activities.length === 0 ? (
                <p className="text-xs text-[#667085]">No activity recorded yet.</p>
              ) : (
                activities.map((act) => (
                  <div key={act.id} className="border-l-2 border-[#14B8A6] pl-3 py-0.5">
                    <p className="text-xs font-semibold text-[#101828]">{act.title}</p>
                    {act.description && (
                      <p className="text-xs text-[#475467]">{act.description}</p>
                    )}
                    <p className="text-[11px] text-[#98A2B3]">{formatDateTime(act.created_at)}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {showConvertModal && (
        <ConvertLeadModal
          lead={lead}
          currency={currency}
          onClose={() => setShowConvertModal(false)}
          onConverted={(updatedLead) => {
            setLead(updatedLead);
            setShowConvertModal(false);
            setToast(`Lead converted with confirmed value ${formatCurrency(updatedLead.estimated_value, currency)}`);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
