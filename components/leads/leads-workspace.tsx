"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Kanban,
  List,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatCurrency, formatRelativeTime } from "@/lib/utils";
import { ConvertLeadModal } from "@/components/leads/convert-lead-modal";
import type { Lead, LeadStatus } from "@/types/database";

const STAGES: LeadStatus[] = ["New", "Contacted", "Qualified", "Converted", "Lost"];

export function LeadsWorkspace({
  initialLeads,
  currency,
  services,
  initialSearch = "",
}: {
  initialLeads: Lead[];
  currency: string;
  services: string[];
  initialSearch?: string;
}) {
  const router = useRouter();
  const [leads, setLeads] = useState<Lead[]>(initialLeads);
  const [viewMode, setViewMode] = useState<"table" | "kanban">("table");
  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [bandFilter, setBandFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"created_at" | "lead_score" | "estimated_value">("created_at");
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Add Lead Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formState, setFormState] = useState({
    full_name: "",
    phone: "",
    email: "",
    service_interest: services[0] || "AC Repair",
    location: "",
    urgency: "this_week",
    estimated_value: "3000",
    notes: "",
  });

  // CSV Import Modal
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvText, setCsvText] = useState(
    "full_name,phone,service_interest,location,estimated_value,notes\nRamesh Kumar,+91 9845012345,Split AC Installation,Whitefield,8500,Needs 1 unit installed"
  );
  const [importing, setImporting] = useState(false);
  const [convertingLead, setConvertingLead] = useState<Lead | null>(null);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return leads
      .filter((l) => {
        if (statusFilter !== "all" && l.status !== statusFilter) return false;
        if (bandFilter !== "all" && l.score_band !== bandFilter) return false;
        if (!q) return true;
        return (
          l.full_name.toLowerCase().includes(q) ||
          l.service_interest.toLowerCase().includes(q) ||
          (l.location ?? "").toLowerCase().includes(q) ||
          (l.phone ?? "").toLowerCase().includes(q) ||
          (l.telegram_username ?? "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === "lead_score") return b.lead_score - a.lead_score;
        if (sortBy === "estimated_value") return b.estimated_value - a.estimated_value;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
  }, [leads, search, statusFilter, bandFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const csvPreviewRows = useMemo(() => {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return [];
    const headers = lines[0].split(",").map((h) => h.trim());
    return lines.slice(1).map((line) => {
      const cols = line.split(",").map((c) => c.trim());
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => {
        obj[h] = cols[i] ?? "";
      });
      return obj;
    });
  }, [csvText]);

  async function handleCreateLead(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formState,
          estimated_value: Number(formState.estimated_value) || 0,
        }),
      });
      const data = await res.json();
      if (res.ok && data.lead) {
        setLeads((prev) => [data.lead, ...prev]);
        setShowAddModal(false);
        setFormState({
          full_name: "",
          phone: "",
          email: "",
          service_interest: services[0] || "AC Repair",
          location: "",
          urgency: "this_week",
          estimated_value: "3000",
          notes: "",
        });
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(id: string, status: LeadStatus) {
    if (status === "Converted") {
      const target = leads.find((l) => l.id === id);
      if (target && target.status !== "Converted") {
        setConvertingLead(target);
        return;
      }
    }
    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status } : l)));
    await fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    router.refresh();
  }

  async function handleDelete(id: string) {
    setLeads((prev) => prev.filter((l) => l.id !== id));
    await fetch(`/api/leads/${id}`, { method: "DELETE" });
    router.refresh();
  }

  async function handleCsvImport() {
    if (csvPreviewRows.length === 0) return;
    setImporting(true);
    try {
      const res = await fetch("/api/leads/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: csvPreviewRows }),
      });
      if (res.ok) {
        const listRes = await fetch("/api/leads");
        const listData = await listRes.json();
        if (listData.leads) setLeads(listData.leads);
        setShowCsvModal(false);
        router.refresh();
      }
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#101828]">Leads Pipeline</h1>
          <p className="text-sm text-[#667085]">
            Manage Telegram-qualified and manually entered customer opportunities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E4E7EC] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                viewMode === "table" ? "bg-[#101828] text-white" : "text-[#475467]"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode("kanban")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                viewMode === "kanban" ? "bg-[#101828] text-white" : "text-[#475467]"
              }`}
            >
              <Kanban className="h-3.5 w-3.5" />
              Kanban
            </button>
          </div>

          <Button variant="outline" size="sm" onClick={() => setShowCsvModal(true)}>
            <Upload className="h-3.5 w-3.5" />
            Import CSV
          </Button>
          <Button variant="primary" size="sm" onClick={() => setShowAddModal(true)}>
            <Plus className="h-3.5 w-3.5" />
            Add Lead
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#98A2B3]" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search customer, service, area..."
              className="pl-9"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Stages</option>
            {STAGES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </Select>
          <Select
            value={bandFilter}
            onChange={(e) => {
              setBandFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Priorities</option>
            <option value="Hot">Hot (75–100)</option>
            <option value="Warm">Warm (50–74)</option>
            <option value="Cold">Cold (0–49)</option>
          </Select>
          <Select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as "created_at" | "lead_score" | "estimated_value")
            }
          >
            <option value="created_at">Sort: Newest</option>
            <option value="lead_score">Sort: Highest AI Score</option>
            <option value="estimated_value">Sort: Highest Value</option>
          </Select>
        </div>
      </Card>

      {viewMode === "table" ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E4E7EC] bg-[#F9FAFB] text-xs font-medium text-[#667085]">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Contact / Telegram</th>
                  <th className="px-4 py-3">Service Interest</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Est. Value</th>
                  <th className="px-4 py-3">AI Score</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Next Follow-up</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F4F7]">
                {paginated.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-[#667085]">
                      No leads match your filters.
                    </td>
                  </tr>
                ) : (
                  paginated.map((lead) => (
                    <tr key={lead.id} className="hover:bg-[#F9FAFB]">
                      <td className="px-4 py-3 font-medium text-[#101828]">
                        <Link href={`/app/leads/${lead.id}`} className="hover:text-[#14B8A6]">
                          {lead.full_name}
                        </Link>
                        {lead.location && (
                          <div className="text-xs text-[#667085]">{lead.location}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#475467]">
                        {lead.phone && <div>{lead.phone}</div>}
                        {lead.telegram_username && (
                          <div className="text-[#14B8A6]">@{lead.telegram_username}</div>
                        )}
                        {!lead.phone && !lead.telegram_username && "—"}
                      </td>
                      <td className="px-4 py-3 text-[#344054]">{lead.service_interest}</td>
                      <td className="px-4 py-3">
                        <Badge variant={lead.source === "telegram" ? "cyan" : "default"}>
                          {lead.source}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {formatCurrency(lead.estimated_value, currency)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            lead.score_band === "Hot"
                              ? "hot"
                              : lead.score_band === "Warm"
                              ? "warm"
                              : "cold"
                          }
                        >
                          {lead.lead_score} · {lead.score_band}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={lead.status}
                          onChange={(e) =>
                            handleStatusChange(lead.id, e.target.value as LeadStatus)
                          }
                          className="rounded-md border border-[#E4E7EC] bg-white px-2 py-1 text-xs font-medium text-[#101828]"
                        >
                          {STAGES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#667085]">
                        {formatRelativeTime(lead.next_follow_up_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Link
                            href={`/app/leads/${lead.id}`}
                            className="rounded px-2 py-1 text-xs font-medium text-[#14B8A6] hover:bg-teal-50"
                          >
                            View
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleDelete(lead.id)}
                            className="rounded p-1 text-[#98A2B3] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            title="Delete lead"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-[#E4E7EC] px-4 py-3 text-xs text-[#667085]">
            <span>
              Showing {paginated.length} of {filtered.length} leads
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <span>
                Page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-5">
          {STAGES.map((stage) => {
            const stageLeads = filtered.filter((l) => l.status === stage);
            return (
              <div key={stage} className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#101828]">{stage}</span>
                  <Badge>{stageLeads.length}</Badge>
                </div>
                <div className="space-y-2.5">
                  {stageLeads.map((lead) => (
                    <Link
                      key={lead.id}
                      href={`/app/leads/${lead.id}`}
                      className="block rounded-lg border border-[#E4E7EC] bg-white p-3 shadow-xs hover:border-[#14B8A6]"
                    >
                      <p className="text-xs font-semibold text-[#101828] truncate">
                        {lead.full_name}
                      </p>
                      <p className="text-[11px] text-[#667085] truncate mt-0.5">
                        {lead.service_interest}
                      </p>
                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-[11px] font-medium text-[#101828]">
                          {formatCurrency(lead.estimated_value, currency)}
                        </span>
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
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Lead Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-[#101828]">Add New Lead</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateLead} className="space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#344054]">
                    Customer Name *
                  </label>
                  <Input
                    required
                    value={formState.full_name}
                    onChange={(e) => setFormState({ ...formState, full_name: e.target.value })}
                    placeholder="Suresh Patel"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#344054]">Phone</label>
                  <Input
                    value={formState.phone}
                    onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
                    placeholder="+91 98450 00000"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#344054]">
                    Service Interest *
                  </label>
                  <Input
                    required
                    value={formState.service_interest}
                    onChange={(e) =>
                      setFormState({ ...formState, service_interest: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#344054]">Location</label>
                  <Input
                    value={formState.location}
                    onChange={(e) => setFormState({ ...formState, location: e.target.value })}
                    placeholder="Indiranagar"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#344054]">Urgency</label>
                  <Select
                    value={formState.urgency}
                    onChange={(e) => setFormState({ ...formState, urgency: e.target.value })}
                  >
                    <option value="immediate">Immediate</option>
                    <option value="this_week">This week</option>
                    <option value="this_month">This month</option>
                    <option value="exploring">Exploring</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#344054]">
                    Estimated Value ({currency})
                  </label>
                  <Input
                    type="number"
                    value={formState.estimated_value}
                    onChange={(e) =>
                      setFormState({ ...formState, estimated_value: e.target.value })
                    }
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Notes</label>
                <Textarea
                  value={formState.notes}
                  onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                  placeholder="Customer enquiry details..."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setShowAddModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save & Score Lead"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {showCsvModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/40 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-bold text-[#101828]">Import Leads via CSV</h2>
              <button
                type="button"
                onClick={() => setShowCsvModal(false)}
                className="rounded-lg p-1 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-[#667085] mb-3">
              Paste CSV rows with headers: <code className="bg-slate-100 px-1 rounded">full_name,phone,service_interest,location,estimated_value,notes</code>
            </p>
            <Textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="font-mono text-xs"
            />
            <div className="mt-3 rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] p-3">
              <p className="text-xs font-semibold text-[#101828] mb-1">
                Preview ({csvPreviewRows.length} rows detected)
              </p>
              <div className="max-h-32 overflow-y-auto text-xs text-[#475467] space-y-1">
                {csvPreviewRows.map((row, idx) => (
                  <div key={idx}>
                    • <strong>{row.full_name}</strong> — {row.service_interest} ({row.location || "N/A"})
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <Button type="button" variant="outline" onClick={() => setShowCsvModal(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={importing || csvPreviewRows.length === 0}
                onClick={handleCsvImport}
              >
                {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : "Import & Score Leads"}
              </Button>
            </div>
          </div>
        </div>
      )}
      {convertingLead && (
        <ConvertLeadModal
          lead={convertingLead}
          currency={currency}
          onClose={() => setConvertingLead(null)}
          onConverted={(updated) => {
            setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
            setConvertingLead(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
