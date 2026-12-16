"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2 } from "lucide-react";
import { onboardingSchema, type OnboardingInput } from "@/schemas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import type { Business } from "@/types/database";

export function SettingsFormClient({ business }: { business: Business }) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      name: business.name,
      industry: business.industry,
      services: business.services.join(", "),
      target_customers: business.target_customers ?? "",
      typical_min_value: business.typical_min_value,
      typical_max_value: business.typical_max_value,
      currency: business.currency,
      preferred_language: business.preferred_language,
      preferred_tone: business.preferred_tone,
      location: business.location ?? "",
    },
  });

  async function onSubmit(values: OnboardingInput) {
    setSaved(false);
    setErrorMsg(null);
    const res = await fetch("/api/business/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Failed to update settings");
      return;
    }
    setSaved(true);
    router.refresh();
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#101828]">Workspace Settings</h1>
        <p className="text-sm text-[#667085]">
          Update your business details used by the Telegram AI agent and lead scoring model.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Business Profile</CardTitle>
          <CardDescription>Entry token: <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs">{business.entry_token || "demo"}</code></CardDescription>
        </CardHeader>
        <CardContent>
          {saved && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
              <CheckCircle2 className="h-4 w-4" />
              Settings saved successfully.
            </div>
          )}
          {errorMsg && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Business Name</label>
                <Input {...register("name")} />
                {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Industry</label>
                <Input {...register("industry")} />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#344054]">
                Services (comma-separated)
              </label>
              <Input {...register("services")} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Target Customers</label>
                <Input {...register("target_customers")} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Location</label>
                <Input {...register("location")} />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Min Deal Value</label>
                <Input type="number" {...register("typical_min_value")} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Max Deal Value</label>
                <Input type="number" {...register("typical_max_value")} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Currency</label>
                <Select {...register("currency")}>
                  <option value="INR">INR</option>
                  <option value="USD">USD</option>
                  <option value="AED">AED</option>
                  <option value="EUR">EUR</option>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Language</label>
                <Select {...register("preferred_language")}>
                  <option value="English">English</option>
                  <option value="English / Hinglish">English / Hinglish</option>
                  <option value="Hindi">Hindi</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#344054]">Tone</label>
                <Select {...register("preferred_tone")}>
                  <option value="Professional & Friendly">Professional &amp; Friendly</option>
                  <option value="Warm & Conversational">Warm &amp; Conversational</option>
                  <option value="Concise & Direct">Concise &amp; Direct</option>
                </Select>
              </div>
            </div>

            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Changes"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
