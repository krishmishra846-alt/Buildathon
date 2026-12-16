"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bot,
  ExternalLink,
  Loader2,
  Mic,
  RefreshCw,
  Search,
  Send,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { formatCurrency, formatDateTime, formatRelativeTime } from "@/lib/utils";
import { ConvertLeadModal } from "@/components/leads/convert-lead-modal";
import { VoiceMessagePlayer } from "@/components/inbox/voice-message-player";
import type { Conversation, ConversationMessage, Lead, LeadStatus } from "@/types/database";

const STAGES: LeadStatus[] = ["New", "Contacted", "Qualified", "Converted", "Lost"];

export function UnifiedInboxClient({
  initialConversations,
  initialSelectedId,
  initialMessages,
  currency,
  telegramBotUrl,
}: {
  initialConversations: Conversation[];
  initialSelectedId: string | null;
  initialMessages: ConversationMessage[];
  currency: string;
  telegramBotUrl: string | null;
}) {
  const [conversations, setConversations] = useState<Conversation[]>(initialConversations);
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const [messages, setMessages] = useState<ConversationMessage[]>(initialMessages);
  const [search, setSearch] = useState("");
  const [composer, setComposer] = useState("");
  const [sending, setSending] = useState(false);
  const [togglingMode, setTogglingMode] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [convertingLead, setConvertingLead] = useState<Lead | null>(null);

  const selectedConv = useMemo(
    () => conversations.find((c) => c.id === selectedId) ?? null,
    [conversations, selectedId]
  );

  const filteredConversations = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        (c.customer_name ?? "").toLowerCase().includes(q) ||
        (c.external_username ?? "").toLowerCase().includes(q) ||
        (c.lead?.service_interest ?? "").toLowerCase().includes(q)
    );
  }, [conversations, search]);

  const refreshInbox = useCallback(
    async (convId: string | null) => {
      try {
        const url = convId
          ? `/api/inbox?conversationId=${encodeURIComponent(convId)}`
          : "/api/inbox";
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (data.conversations) setConversations(data.conversations);
        if (convId && data.messages) setMessages(data.messages);
      } catch {
        // Ignore transient poll errors
      }
    },
    []
  );

  useEffect(() => {
    const interval = setInterval(() => {
      refreshInbox(selectedId);
    }, 5000);
    return () => clearInterval(interval);
  }, [selectedId, refreshInbox]);

  async function selectConversation(id: string) {
    setSelectedId(id);
    setNotice(null);
    await refreshInbox(id);
  }

  async function handleToggleMode() {
    if (!selectedConv) return;
    const nextMode = selectedConv.agent_mode === "ai" ? "human" : "ai";
    setTogglingMode(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/inbox/${selectedConv.id}/mode`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agent_mode: nextMode }),
      });
      if (res.ok) {
        setConversations((prev) =>
          prev.map((c) => (c.id === selectedConv.id ? { ...c, agent_mode: nextMode } : c))
        );
        setNotice(
          nextMode === "human"
            ? "Human takeover active: AI auto-replies are paused for this chat."
            : "AI mode restored: Gemini will handle incoming messages."
        );
      }
    } finally {
      setTogglingMode(false);
    }
  }

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedConv || !composer.trim()) return;
    setSending(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/inbox/${selectedConv.id}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: composer.trim() }),
      });
      const data = await res.json();
      if (data.message) {
        setMessages((prev) => [...prev, data.message]);
        setComposer("");
      }
      if (data.warning) {
        setNotice(data.warning);
      } else if (!res.ok) {
        setNotice(data.error || "Failed to send message");
      }
    } finally {
      setSending(false);
    }
  }

  async function handleLeadStatusUpdate(status: LeadStatus) {
    if (!selectedConv?.lead) return;
    if (status === "Converted" && selectedConv.lead.status !== "Converted") {
      setConvertingLead(selectedConv.lead);
      return;
    }
    const leadId = selectedConv.lead.id;
    setConversations((prev) =>
      prev.map((c) =>
        c.id === selectedConv.id && c.lead ? { ...c, lead: { ...c.lead, status } } : c
      )
    );
    await fetch(`/api/leads/${leadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
  }

  if (conversations.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E4E7EC] bg-white p-10 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-[#14B8A6]">
          <Send className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-[#101828]">No Telegram Conversations Yet</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#667085]">
          Real customer chats from your Telegram bot appear here automatically. Start a conversation with your bot to see live AI qualification and human takeover in action.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {telegramBotUrl ? (
            <a
              href={telegramBotUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-[#14B8A6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0D9488]"
            >
              <Send className="h-4 w-4" />
              Message Bot on Telegram
            </a>
          ) : (
            <Link
              href="/app/integrations"
              className="inline-flex items-center gap-2 rounded-xl bg-[#101828] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D2939]"
            >
              Configure Telegram Integration
            </Link>
          )}
        </div>
      </div>
    );
  }

  const lead = selectedConv?.lead ?? null;

  return (
    <div className="flex h-[calc(100vh-8.5rem)] min-h-[560px] flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#101828]">Unified Inbox</h1>
          <p className="text-xs text-[#667085]">
            Live Telegram conversations with AI qualification and instant human takeover.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refreshInbox(selectedId)}>
          <RefreshCw className="h-3.5 w-3.5" />
          Sync Now
        </Button>
      </div>

      <div className="grid flex-1 min-h-0 gap-4 lg:grid-cols-12">
        {/* LEFT COLUMN: CONVERSATIONS */}
        <div className="lg:col-span-3 flex flex-col rounded-2xl border border-[#E4E7EC] bg-white overflow-hidden">
          <div className="border-b border-[#F2F4F7] p-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#98A2B3]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search chats..."
                className="h-9 pl-8 text-xs"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#F2F4F7]">
            {filteredConversations.map((conv) => {
              const active = conv.id === selectedId;
              const name =
                conv.customer_name ||
                (conv.external_username ? `@${conv.external_username}` : `Chat ${conv.external_chat_id}`);

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => selectConversation(conv.id)}
                  className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                    active ? "bg-teal-50/70 border-l-4 border-l-[#14B8A6]" : "hover:bg-[#F9FAFB]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#101828] truncate flex items-center gap-1.5">
                      <Send className="h-3 w-3 text-[#22D3EE] shrink-0" />
                      {name}
                    </span>
                    <span className="text-[11px] text-[#98A2B3] shrink-0">
                      {formatRelativeTime(conv.last_message_at)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-xs text-[#667085] truncate">
                      {conv.lead?.service_interest || "Telegram enquiry"}
                    </span>
                    {conv.unread_count > 0 && (
                      <span className="rounded-full bg-[#14B8A6] px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {conv.unread_count}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-center gap-1.5">
                    <Badge variant={conv.agent_mode === "human" ? "warning" : "teal"}>
                      {conv.agent_mode === "human" ? "Human" : "AI"}
                    </Badge>
                    {conv.lead && (
                      <Badge
                        variant={
                          conv.lead.score_band === "Hot"
                            ? "hot"
                            : conv.lead.score_band === "Warm"
                            ? "warm"
                            : "cold"
                        }
                      >
                        {conv.lead.score_band} · {conv.lead.lead_score}
                      </Badge>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* CENTER COLUMN: CHAT WINDOW */}
        <div className="lg:col-span-6 flex flex-col rounded-2xl border border-[#E4E7EC] bg-white overflow-hidden">
          {selectedConv ? (
            <>
              <div className="flex items-center justify-between border-b border-[#E4E7EC] px-4 py-3">
                <div>
                  <h2 className="text-sm font-bold text-[#101828]">
                    {selectedConv.customer_name ||
                      (selectedConv.external_username
                        ? `@${selectedConv.external_username}`
                        : `Telegram #${selectedConv.external_chat_id}`)}
                  </h2>
                  <p className="text-[11px] text-[#667085]">
                    Channel: Telegram · Status: {selectedConv.status}
                  </p>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant={selectedConv.agent_mode === "human" ? "primary" : "outline"}
                  onClick={handleToggleMode}
                  disabled={togglingMode}
                >
                  {selectedConv.agent_mode === "human" ? (
                    <>
                      <UserCheck className="h-3.5 w-3.5" />
                      Human Mode (Switch to AI)
                    </>
                  ) : (
                    <>
                      <Bot className="h-3.5 w-3.5 text-[#14B8A6]" />
                      AI Mode (Take Over)
                    </>
                  )}
                </Button>
              </div>

              {notice && (
                <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
                  {notice}
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F9FAFB]">
                {messages.length === 0 ? (
                  <p className="text-center text-xs text-[#667085] py-8">
                    No messages in this conversation yet.
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isCustomer = msg.sender_type === "customer";
                    const meta = (msg.metadata ?? {}) as {
                      message_type?: string;
                      media_type?: string;
                      storage_path?: string | null;
                      duration?: number | null;
                      duration_sec?: number | null;
                      processing_status?: string;
                      extracted_fields?: Record<string, string | number | null>;
                    };
                    const isVoice =
                      meta.message_type === "voice" ||
                      meta.media_type === "voice" ||
                      meta.media_type === "audio";
                    const extractedEntries = Object.entries(meta.extracted_fields ?? {}).filter(
                      ([, v]) => v !== null && v !== undefined && String(v).trim() !== ""
                    );

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isCustomer ? "items-start" : "items-end"}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm shadow-xs ${
                            isCustomer
                              ? "bg-white border border-[#E4E7EC] text-[#101828]"
                              : msg.sender_type === "owner" || msg.sender_type === "human"
                              ? "bg-[#14B8A6] text-white"
                              : msg.sender_type === "automation"
                              ? "bg-[#475467] text-white"
                              : "bg-[#101828] text-white"
                          }`}
                        >
                          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wide opacity-75 mb-1">
                            <span>
                              {msg.sender_type === "customer"
                                ? "Customer"
                                : msg.sender_type === "owner" || msg.sender_type === "human"
                                ? "Owner"
                                : msg.sender_type === "automation"
                                ? "Automation"
                                : "LeadPulse AI"}
                            </span>
                            {isVoice && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 text-teal-800 px-2 py-0.5 normal-case">
                                <Mic className="h-3 w-3" />
                                Voice
                              </span>
                            )}
                          </div>
                          {isVoice && (
                            <VoiceMessagePlayer
                              messageId={msg.id}
                              durationSec={meta.duration ?? meta.duration_sec}
                              processingStatus={meta.processing_status}
                              hasStoredMedia={Boolean(meta.storage_path)}
                              onRetried={(updated) => {
                                setMessages((prev) =>
                                  prev.map((m) =>
                                    m.id === msg.id
                                      ? {
                                          ...m,
                                          content: updated.transcript,
                                          metadata: updated.metadata,
                                        }
                                      : m
                                  )
                                );
                              }}
                            />
                          )}
                          {isVoice && (
                            <p className="text-[11px] font-semibold text-[#667085] mb-0.5">
                              Transcript:
                            </p>
                          )}
                          <p className="whitespace-pre-line">{msg.content}</p>
                          {isVoice && extractedEntries.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5 border-t border-[#F2F4F7] pt-2">
                              {extractedEntries.map(([k, v]) => (
                                <span
                                  key={k}
                                  className="rounded-md bg-[#F2F4F7] px-2 py-0.5 text-[10px] font-medium text-[#344054]"
                                >
                                  {k.replace("_", " ")}: {String(v)}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        <span className="mt-1 text-[10px] text-[#98A2B3]">
                          {formatDateTime(msg.created_at)}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              {selectedConv.external_chat_id.startsWith("demo_chat_") ? (
                <div className="border-t border-[#E4E7EC] bg-[#F9FAFB] px-4 py-3 text-xs text-[#667085]">
                  <span className="font-semibold text-[#101828]">
                    Sample Demo Conversation (Read-Only):
                  </span>{" "}
                  Simulated customer threads do not send live Telegram messages. Message{" "}
                  <span className="font-mono">@Lead_Pu_Lse_bot</span> with{" "}
                  <span className="font-mono">start=demo</span> to test real-time two-way replies.
                </div>
              ) : (
                <form
                  onSubmit={handleSendReply}
                  className="flex items-center gap-2 border-t border-[#E4E7EC] bg-white p-3"
                >
                  <Input
                    value={composer}
                    onChange={(e) => setComposer(e.target.value)}
                    placeholder={
                      selectedConv.agent_mode === "human"
                        ? "Type your reply to send on Telegram..."
                        : "Send a reply as owner (or click Take Over to pause AI)..."
                    }
                  />
                  <Button type="submit" variant="primary" disabled={sending || !composer.trim()}>
                    {sending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    Send
                  </Button>
                </form>
              )}
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center text-sm text-[#667085]">
              Select a conversation from the left.
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: CUSTOMER INTELLIGENCE */}
        <div className="lg:col-span-3 rounded-2xl border border-[#E4E7EC] bg-white p-4 overflow-y-auto space-y-4">
          <h3 className="text-sm font-bold text-[#101828]">Customer Intelligence</h3>

          {lead ? (
            <>
              <div className="rounded-xl bg-[#F9FAFB] p-3 border border-[#E4E7EC]">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#667085]">Lead Score</span>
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
              </div>

              <dl className="space-y-2.5 text-xs">
                <div>
                  <dt className="text-[#667085]">Customer</dt>
                  <dd className="font-semibold text-[#101828]">{lead.full_name}</dd>
                </div>
                <div>
                  <dt className="text-[#667085]">Service Interest</dt>
                  <dd className="font-medium text-[#101828]">{lead.service_interest}</dd>
                </div>
                <div>
                  <dt className="text-[#667085]">Estimated Budget / Value</dt>
                  <dd className="font-medium text-[#101828]">
                    {lead.stated_budget || formatCurrency(lead.estimated_value, currency)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#667085]">Urgency</dt>
                  <dd className="font-medium capitalize text-[#101828]">
                    {lead.urgency || "Not specified"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#667085]">Follow-up Deadline</dt>
                  <dd className="font-medium text-[#101828]">
                    {formatDateTime(lead.next_follow_up_at)}
                  </dd>
                </div>
              </dl>

              <div>
                <label className="mb-1 block text-xs text-[#667085]">Lead Status</label>
                <Select
                  value={lead.status}
                  onChange={(e) => handleLeadStatusUpdate(e.target.value as LeadStatus)}
                  className="h-9 text-xs"
                >
                  {STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="rounded-xl bg-[#F9FAFB] p-3 border border-[#E4E7EC] text-xs">
                <p className="font-semibold text-[#667085]">AI Summary</p>
                <p className="mt-1 text-[#344054]">{lead.ai_summary || "—"}</p>
              </div>

              <div className="rounded-xl bg-teal-50/70 p-3 border border-teal-200 text-xs">
                <p className="font-semibold text-teal-800">Suggested Action</p>
                <p className="mt-1 text-teal-950">{lead.recommended_action || "—"}</p>
              </div>

              <Link
                href={`/app/leads/${lead.id}`}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white py-2 text-xs font-semibold text-[#101828] hover:bg-[#F9FAFB]"
              >
                Open Full Lead Record
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>

              {lead.status !== "Converted" && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  className="w-full"
                  onClick={() => setConvertingLead(lead)}
                >
                  Convert Lead
                </Button>
              )}
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-[#E4E7EC] p-4 text-xs text-[#667085]">
              AI is still gathering initial details from this customer. Once they share their service &amp; urgency, the structured lead record will appear here automatically.
            </div>
          )}
        </div>
      </div>

      {convertingLead && (
        <ConvertLeadModal
          lead={convertingLead}
          currency={currency}
          onClose={() => setConvertingLead(null)}
          onConverted={(updatedLead) => {
            setConversations((prev) =>
              prev.map((c) =>
                c.lead?.id === updatedLead.id ? { ...c, lead: updatedLead } : c
              )
            );
            setConvertingLead(null);
            setNotice(
              `Lead converted with confirmed value ${formatCurrency(updatedLead.estimated_value, currency)}.`
            );
          }}
        />
      )}
    </div>
  );
}
