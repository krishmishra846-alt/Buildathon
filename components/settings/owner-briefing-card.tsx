"use client";

import { useState } from "react";
import { Bot, CheckCircle2, ExternalLink, Loader2, Send, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface OwnerLinkState {
  id: string;
  is_verified: boolean;
  telegram_username: string | null;
  telegram_user_id: string | null;
  daily_briefing_enabled: boolean;
  timezone: string;
}

export function OwnerBriefingCard({
  initialLink,
}: {
  initialLink: OwnerLinkState | null;
}) {
  const [link, setLink] = useState<OwnerLinkState | null>(initialLink);
  const [deepLinkUrl, setDeepLinkUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleGenerateLink() {
    setBusy("link");
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await fetch("/api/business/owner-telegram", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to generate owner linking URL");
        return;
      }
      setLink(data.link);
      setDeepLinkUrl(data.deepLinkUrl);
    } finally {
      setBusy(null);
    }
  }

  async function handleToggleBriefing(enabled: boolean) {
    setBusy("toggle");
    setErrorMsg(null);
    try {
      const res = await fetch("/api/business/owner-telegram", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ daily_briefing_enabled: enabled }),
      });
      const data = await res.json();
      if (res.ok && data.link) {
        setLink(data.link);
        setNotice(`Daily Business Briefing ${enabled ? "enabled" : "disabled"}.`);
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleDisconnect() {
    setBusy("disconnect");
    setErrorMsg(null);
    try {
      await fetch("/api/business/owner-telegram", { method: "DELETE" });
      setLink(null);
      setDeepLinkUrl(null);
      setNotice("Owner Telegram disconnected.");
    } finally {
      setBusy(null);
    }
  }

  async function handleSendNow() {
    setBusy("send");
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await fetch("/api/business/owner-telegram/briefing", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not send briefing.");
        return;
      }
      setNotice("Daily Business Briefing delivered to your connected Telegram!");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-[#14B8A6]" />
            AI Business Daily Briefing (Owner Telegram)
          </CardTitle>
          <CardDescription>
            Receive a daily 10:00 AM IST summary of new enquiries, Hot leads, overdue follow-ups, and pending payment verifications.
          </CardDescription>
        </div>
        {link?.is_verified ? (
          <Badge variant="success">Connected</Badge>
        ) : (
          <Badge variant="warning">Not Connected</Badge>
        )}
      </CardHeader>

      <CardContent className="space-y-4 text-sm">
        {notice && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
            {errorMsg}
          </div>
        )}

        {link?.is_verified ? (
          <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-4 text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-[#667085]">Connected Owner Account</span>
              <span className="font-semibold text-[#101828]">
                {link.telegram_username ? `@${link.telegram_username}` : `TG #${link.telegram_user_id}`}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#667085]">Schedule</span>
              <span className="text-[#344054]">Daily at 10:00 AM IST (Asia/Kolkata)</span>
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-[#667085]">Enable Daily Briefing</span>
              <input
                type="checkbox"
                checked={link.daily_briefing_enabled}
                disabled={busy === "toggle"}
                onChange={(e) => handleToggleBriefing(e.target.checked)}
              />
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-xs text-amber-900">
            Connect your owner Telegram account via a secure one-time link so only you receive confidential business summaries.
          </div>
        )}

        {deepLinkUrl && (
          <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3.5 text-xs space-y-2">
            <p className="font-semibold text-teal-900">
              One-time Owner Verification Link (valid 15 minutes):
            </p>
            <a
              href={deepLinkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-3.5 py-2 font-semibold text-white hover:bg-[#0D9488]"
            >
              Open Telegram &amp; Verify Owner Account
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleGenerateLink}
            disabled={busy === "link"}
          >
            {busy === "link" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {link?.is_verified ? "Relink Owner Telegram" : "Connect Owner Telegram"}
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={handleSendNow}
            disabled={busy === "send"}
          >
            {busy === "send" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            Send Briefing Now
          </Button>

          {link?.is_verified && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleDisconnect}
              disabled={busy === "disconnect"}
            >
              <Unlink className="h-3.5 w-3.5" />
              Disconnect
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
