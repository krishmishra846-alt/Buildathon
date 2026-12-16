"use client";

import { useState } from "react";
import { Loader2, Megaphone, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import type { CampaignDraft } from "@/types/database";

export default function CampaignStudioPage() {
  const [form, setForm] = useState({
    service_name: "Split AC Installation & Pre-Summer Servicing",
    campaign_goal: "Generate weekend service bookings",
    target_audience: "Homeowners & apartments",
    offer_details: "Free gas pressure check with every deep service",
    platform: "Instagram & WhatsApp",
    language: "English / Hinglish",
    tone: "Professional & Friendly",
  });
  const [loading, setLoading] = useState(false);
  const [campaign, setCampaign] = useState<CampaignDraft | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to generate campaign");
        return;
      }
      setCampaign(data.campaign);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#101828]">Campaign Studio</h1>
        <p className="text-sm text-[#667085]">
          Generate and save promotional copy for Instagram, Facebook, and WhatsApp. Manual publishing only.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-[#14B8A6]" />
              Campaign Brief
            </CardTitle>
            <CardDescription>Describe your offer and target customers</CardDescription>
          </CardHeader>
          <CardContent>
            {error && (
              <div className="mb-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</div>
            )}
            <form onSubmit={handleGenerate} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Service</label>
                <Input
                  value={form.service_name}
                  onChange={(e) => setForm({ ...form, service_name: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Goal</label>
                <Input
                  value={form.campaign_goal}
                  onChange={(e) => setForm({ ...form, campaign_goal: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Audience</label>
                <Input
                  value={form.target_audience}
                  onChange={(e) => setForm({ ...form, target_audience: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Offer</label>
                <Textarea
                  value={form.offer_details}
                  onChange={(e) => setForm({ ...form, offer_details: e.target.value })}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#344054]">Language</label>
                  <Select
                    value={form.language}
                    onChange={(e) => setForm({ ...form, language: e.target.value })}
                  >
                    <option value="English">English</option>
                    <option value="English / Hinglish">English / Hinglish</option>
                    <option value="Hindi">Hindi</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#344054]">Tone</label>
                  <Select
                    value={form.tone}
                    onChange={(e) => setForm({ ...form, tone: e.target.value })}
                  >
                    <option value="Professional & Friendly">Professional &amp; Friendly</option>
                    <option value="Urgent & Action-Oriented">Urgent &amp; Action-Oriented</option>
                    <option value="Warm & Local">Warm &amp; Local</option>
                  </Select>
                </div>
              </div>
              <Button type="submit" variant="primary" className="w-full" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating with Gemini...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Generate &amp; Save Draft
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Generated Campaign Assets</CardTitle>
            <CardDescription>Copy and customize before posting</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!campaign ? (
              <div className="rounded-xl border border-dashed border-[#E4E7EC] p-10 text-center text-sm text-[#667085]">
                Fill out the brief and click Generate to create Instagram, Facebook, WhatsApp, and CTA copy.
              </div>
            ) : (
              <>
                <div>
                  <p className="text-xs font-semibold text-[#667085] mb-1">Instagram Caption</p>
                  <Textarea defaultValue={campaign.generated_content.instagram_caption} />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#667085] mb-1">Facebook Post</p>
                  <Textarea defaultValue={campaign.generated_content.facebook_post} />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#667085] mb-1">WhatsApp Broadcast Draft</p>
                  <Textarea defaultValue={campaign.generated_content.whatsapp_message} />
                </div>
                <div className="grid gap-4 sm:grid-cols-2 text-xs">
                  <div className="rounded-xl bg-[#F9FAFB] p-3 border border-[#E4E7EC]">
                    <p className="font-semibold text-[#101828] mb-1">Headlines &amp; CTAs</p>
                    <ul className="space-y-1 text-[#475467]">
                      {(campaign.generated_content.headlines ?? []).map((h, i) => (
                        <li key={i}>• {h}</li>
                      ))}
                      {(campaign.generated_content.ctas ?? []).map((c, i) => (
                        <li key={`cta-${i}`} className="text-[#14B8A6] font-medium">
                          CTA: {c}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl bg-[#F9FAFB] p-3 border border-[#E4E7EC]">
                    <p className="font-semibold text-[#101828] mb-1">Schedule Suggestions</p>
                    <ul className="space-y-1 text-[#475467]">
                      {(campaign.generated_content.schedule_suggestions ?? []).map((s, i) => (
                        <li key={i}>• {s}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
