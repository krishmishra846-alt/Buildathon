"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink, MessageCircle, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/input";
import { formatDateTime } from "@/lib/utils";
import type { FollowUpDraft } from "@/types/database";

type TabKey = "overdue" | "today" | "upcoming" | "completed";

export function FollowUpsClient({ initialDrafts }: { initialDrafts: FollowUpDraft[] }) {
  const [drafts, setDrafts] = useState<FollowUpDraft[]>(initialDrafts);
  const [tab, setTab] = useState<TabKey>("overdue");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const endOfToday = startOfToday + 86400000;

  const categorized = useMemo(() => {
    const overdue: FollowUpDraft[] = [];
    const today: FollowUpDraft[] = [];
    const upcoming: FollowUpDraft[] = [];
    const completed: FollowUpDraft[] = [];

    for (const d of drafts) {
      if (d.status === "completed") {
        completed.push(d);
        continue;
      }
      const dueMs = new Date(d.due_at).getTime();
      if (dueMs < startOfToday) {
        overdue.push(d);
      } else if (dueMs >= startOfToday && dueMs < endOfToday) {
        today.push(d);
      } else {
        upcoming.push(d);
      }
    }
    return { overdue, today, upcoming, completed };
  }, [drafts, startOfToday, endOfToday]);

  const activeList = categorized[tab];

  async function handleCopy(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  async function handleSaveEdit(id: string) {
    const res = await fetch("/api/follow-ups", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, message_text: editText }),
    });
    const data = await res.json();
    if (res.ok && data.draft) {
      setDrafts((prev) => prev.map((d) => (d.id === id ? data.draft : d)));
      setEditingId(null);
    }
  }

  async function handleMarkContacted(id: string) {
    const res = await fetch("/api/follow-ups", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "completed", markContacted: true }),
    });
    const data = await res.json();
    if (res.ok && data.draft) {
      setDrafts((prev) => prev.map((d) => (d.id === id ? data.draft : d)));
    }
  }

  function buildWhatsAppUrl(draft: FollowUpDraft): string {
    const rawPhone = (draft.lead?.phone || "").replace(/[^\d]/g, "");
    const text = encodeURIComponent(draft.message_text);
    return rawPhone
      ? `https://wa.me/${rawPhone}?text=${text}`
      : `https://wa.me/?text=${text}`;
  }

  const tabs: { key: TabKey; label: string; count: number }[] = [
    { key: "overdue", label: "Overdue", count: categorized.overdue.length },
    { key: "today", label: "Due Today", count: categorized.today.length },
    { key: "upcoming", label: "Upcoming", count: categorized.upcoming.length },
    { key: "completed", label: "Completed", count: categorized.completed.length },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#101828]">Follow-up Management</h1>
        <p className="text-sm text-[#667085]">
          Review overdue, today&apos;s, and upcoming follow-ups. WhatsApp uses click-to-chat so you stay in control before sending.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              tab === t.key
                ? "bg-[#101828] text-white"
                : "border border-[#E4E7EC] bg-white text-[#475467] hover:bg-[#F9FAFB]"
            }`}
          >
            {t.label}
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                tab === t.key ? "bg-[#14B8A6] text-white" : "bg-[#F2F4F7] text-[#344054]"
              }`}
            >
              {t.count}
            </span>
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {activeList.length === 0 ? (
          <Card className="p-8 text-center text-sm text-[#667085]">
            No follow-ups in this category. Generate personalized follow-up drafts from any lead&apos;s detail page.
          </Card>
        ) : (
          activeList.map((draft) => {
            const isEditing = editingId === draft.id;
            return (
              <Card key={draft.id}>
                <CardContent className="p-5">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center mb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/app/leads/${draft.lead_id}`}
                          className="text-base font-semibold text-[#101828] hover:text-[#14B8A6]"
                        >
                          {draft.lead?.full_name || "Customer"}
                        </Link>
                        {draft.lead && (
                          <Badge
                            variant={
                              draft.lead.score_band === "Hot"
                                ? "hot"
                                : draft.lead.score_band === "Warm"
                                ? "warm"
                                : "cold"
                            }
                          >
                            {draft.lead.lead_score} · {draft.lead.score_band}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-[#667085]">
                        {draft.lead?.service_interest} · Due {formatDateTime(draft.due_at)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleCopy(draft.id, draft.message_text)}
                      >
                        {copiedId === draft.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedId === draft.id ? "Copied" : "Copy"}
                      </Button>

                      <a
                        href={buildWhatsAppUrl(draft)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB]"
                      >
                        <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                        Open WhatsApp
                        <ExternalLink className="h-3 w-3" />
                      </a>

                      {draft.status !== "completed" && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleMarkContacted(draft.id)}
                        >
                          <Check className="h-3.5 w-3.5" />
                          Mark Contacted
                        </Button>
                      )}
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2">
                      <Textarea
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                      />
                      <div className="flex gap-2">
                        <Button size="sm" variant="primary" onClick={() => handleSaveEdit(draft.id)}>
                          <Save className="h-3.5 w-3.5" />
                          Save
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setEditingId(null)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-[#F9FAFB] p-3.5 border border-[#E4E7EC] flex items-start justify-between gap-4">
                      <p className="text-sm text-[#344054]">{draft.message_text}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(draft.id);
                          setEditText(draft.message_text);
                        }}
                        className="text-xs font-medium text-[#14B8A6] hover:underline shrink-0 cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
