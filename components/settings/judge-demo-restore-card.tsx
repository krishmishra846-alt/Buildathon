"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function JudgeDemoRestoreCard({ businessName }: { businessName: string }) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleRestore() {
    setRestoring(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/demo/restore-judge", { method: "POST" });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to restore judge demo workspace");
        return;
      }
      setMessage(data.message ?? "Judge demo workspace restored.");
      setConfirmOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setRestoring(false);
    }
  }

  return (
    <Card className="border-amber-200 bg-amber-50/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <RotateCcw className="h-4 w-4 text-amber-700" />
          Restore Judge Demo Workspace
        </CardTitle>
        <CardDescription>
          Reset synthetic sample leads, conversations, installments, and payments for{" "}
          <span className="font-semibold text-[#101828]">{businessName}</span> back to their
          initial demonstration state.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {message && (
          <div className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
            {message}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        {!confirmOpen ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirmOpen(true)}
            className="border-amber-300 bg-white text-amber-900 hover:bg-amber-50"
          >
            <RotateCcw className="h-4 w-4" />
            Restore Judge Demo Workspace
          </Button>
        ) : (
          <div className="rounded-xl border border-amber-300 bg-white p-4 space-y-3">
            <div className="flex items-start gap-2 text-xs text-[#344054]">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
              <div>
                <p className="font-semibold text-[#101828]">Confirm Demo Data Restoration</p>
                <p className="mt-1">
                  This will delete and recreate only the synthetic demo records for{" "}
                  <strong>{businessName}</strong>. Your Judge Auth account, business
                  settings, live Telegram leads, and all other user workspaces will remain
                  untouched. No Telegram notifications will be sent.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="primary"
                onClick={handleRestore}
                disabled={restoring}
              >
                {restoring ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Restoring...
                  </>
                ) : (
                  "Confirm Restore"
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmOpen(false)}
                disabled={restoring}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
