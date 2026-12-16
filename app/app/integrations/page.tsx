"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageCircle,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";

interface StatusResponse {
  botInfo: { ok: boolean; username?: string; firstName?: string; error?: string };
  webhookInfo: {
    ok: boolean;
    url?: string;
    pendingUpdateCount?: number;
    lastErrorMessage?: string;
    error?: string;
  };
  checkedAt: string;
  botUsername: string | null;
  entryToken: string;
}

export default function IntegrationsPage() {
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [rotating, setRotating] = useState(false);

  async function handleRotateToken() {
    setRotating(true);
    try {
      const res = await fetch("/api/business/telegram-link/rotate", { method: "POST" });
      const data = await res.json();
      if (res.ok && data.entry_token) {
        setStatus((prev) => (prev ? { ...prev, entryToken: data.entry_token } : prev));
      }
    } finally {
      setRotating(false);
    }
  }

  const checkStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/integrations/telegram/status", { cache: "no-store" });
      if (res.ok) {
        setStatus(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/integrations/telegram/status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setStatus(data);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const botUrl = status?.botUsername
    ? `https://t.me/${status.botUsername}?start=${encodeURIComponent(status.entryToken)}`
    : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#101828]">Channel Integrations</h1>
        <p className="text-sm text-[#667085]">
          Manage your live Telegram Bot API connection and view upcoming channel adapters.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Telegram Card */}
        <Card>
          <CardHeader className="flex flex-row items-start justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-[#14B8A6]" />
                Telegram Bot API
              </CardTitle>
              <CardDescription>
                Live conversational AI sales receptionist
              </CardDescription>
            </div>
            {status?.botInfo.ok ? (
              <Badge variant="success">Connected</Badge>
            ) : (
              <Badge variant="warning">Setup Needed</Badge>
            )}
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {loading && !status ? (
              <div className="flex items-center gap-2 text-[#667085]">
                <Loader2 className="h-4 w-4 animate-spin" />
                Checking Telegram Bot API...
              </div>
            ) : (
              <>
                <div className="rounded-xl bg-[#F9FAFB] p-4 border border-[#E4E7EC] space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#667085]">Bot Username</span>
                    <span className="font-semibold text-[#101828]">
                      {status?.botUsername ? `@${status.botUsername}` : "Not configured"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#667085]">Webhook URL</span>
                    <span className="font-mono text-[#101828] truncate max-w-[240px]">
                      {status?.webhookInfo.url || "Not registered"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#667085]">Last Connection Check</span>
                    <span className="text-[#344054]">{formatDateTime(status?.checkedAt)}</span>
                  </div>
                </div>

                {!status?.botInfo.ok && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">Telegram Bot Token Required</p>
                      <p className="mt-0.5">{status?.botInfo.error}</p>
                    </div>
                  </div>
                )}

                {status?.webhookInfo.lastErrorMessage && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                    Webhook warning: {status.webhookInfo.lastErrorMessage}
                  </div>
                )}

                <div className="flex flex-wrap gap-2.5">
                  <Button variant="outline" size="sm" onClick={checkStatus} disabled={loading}>
                    {loading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    Test Connection
                  </Button>

                  {botUrl && (
                    <a
                      href={botUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D9488]"
                    >
                      Open Bot in Telegram
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleRotateToken}
                    disabled={rotating}
                  >
                    {rotating ? "Rotating..." : "Rotate Deep-Link Token"}
                  </Button>
                </div>

                {botUrl && (
                  <p className="text-[11px] font-mono text-[#475467] break-all">
                    Business Deep Link: {botUrl}
                  </p>
                )}

                <div className="border-t border-[#F2F4F7] pt-3 text-xs text-[#667085] space-y-1">
                  <p className="font-semibold text-[#101828]">Setup Instructions</p>
                  <p>1. Create a bot via @BotFather and copy the bot token.</p>
                  <p>2. Set TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME, and TELEGRAM_WEBHOOK_SECRET in your deployment.</p>
                  <p>3. Run <code className="bg-slate-100 px-1 rounded">npx tsx scripts/set-telegram-webhook.ts</code> after deploying to HTTPS.</p>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* WhatsApp Future Card */}
        <Card>
          <CardHeader className="flex flex-row items-start justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <MessageCircle className="h-5 w-5 text-emerald-600" />
                WhatsApp Business API
              </CardTitle>
              <CardDescription>
                Coming soon — WhatsApp Business API integration.
              </CardDescription>
            </div>
            <Badge variant="default">Coming Soon</Badge>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-[#475467]">
            <p>
              LeadPulse AI&apos;s shared agent engine (<code className="text-xs bg-slate-100 px-1 rounded">lib/agent/agent-engine.ts</code>) is channel-agnostic and ready for a WhatsApp Cloud API webhook adapter.
            </p>
            <div className="rounded-xl bg-[#F9FAFB] p-4 border border-[#E4E7EC] space-y-2 text-xs">
              <div className="flex items-center gap-2 text-[#101828] font-medium">
                <CheckCircle2 className="h-4 w-4 text-[#14B8A6]" />
                Currently available: WhatsApp click-to-chat in Follow-ups
              </div>
              <p className="text-[#667085]">
                Full automated WhatsApp Business API messaging is planned as a future enhancement and is not represented as active yet.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
