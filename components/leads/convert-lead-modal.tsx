"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Lead } from "@/types/database";

export function ConvertLeadModal({
  lead,
  currency,
  onClose,
  onConverted,
}: {
  lead: Lead;
  currency: string;
  onClose: () => void;
  onConverted: (updatedLead: Lead) => void;
}) {
  const [dealValue, setDealValue] = useState(
    String(lead.final_deal_value ?? lead.estimated_value ?? 0)
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm(e: React.FormEvent) {
    e.preventDefault();
    const numericVal = Number(dealValue);
    if (!Number.isFinite(numericVal) || numericVal < 0) {
      setError("Enter a valid non-negative deal value.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "Converted",
          estimated_value: numericVal,
          ownerConfirmedConversion: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to convert lead.");
        return;
      }
      if (data.lead) {
        onConverted(data.lead);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/45 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-[#E4E7EC] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#101828]">Confirm Lead Conversion</h2>
              <p className="text-xs text-[#667085]">Business-owner confirmation required</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#667085] hover:bg-[#F2F4F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-[#F9FAFB] p-3.5 border border-[#E4E7EC] text-xs space-y-1">
          <p className="font-semibold text-[#101828]">{lead.full_name}</p>
          <p className="text-[#475467]">{lead.service_interest}</p>
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleConfirm} className="mt-4 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#344054]">
              Confirm Actual Deal Value ({currency})
            </label>
            <Input
              type="number"
              min="0"
              step="any"
              required
              value={dealValue}
              onChange={(e) => setDealValue(e.target.value)}
            />
            <p className="mt-1 text-[11px] text-[#667085]">
              This amount moves from Estimated Open Pipeline to Confirmed Converted Revenue.
            </p>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Confirming...
                </>
              ) : (
                "Confirm Conversion"
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
