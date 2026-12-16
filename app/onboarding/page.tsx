"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Bot, CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { onboardingSchema, type OnboardingInput } from "@/schemas";
import { LeadPulseLogo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";

export default function OnboardingPage() {
  const router = useRouter();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadingDemo, setLoadingDemo] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      name: "",
      industry: "AC Repair & HVAC Installation",
      services: "Split AC Installation, AC Gas Refill, Emergency AC Repair, Annual Maintenance (AMC)",
      target_customers: "Homeowners, apartments, clinics, and local offices",
      typical_min_value: 1000,
      typical_max_value: 50000,
      currency: "INR",
      preferred_language: "English / Hinglish",
      preferred_tone: "Professional & Friendly",
      location: "Bengaluru",
    },
  });

  async function onSubmit(values: OnboardingInput) {
    setErrorMsg(null);
    try {
      const res = await fetch("/api/business/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? "Failed to save business profile");
        return;
      }
      router.push("/app/dashboard");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Network error");
    }
  }

  async function handleLoadDemo() {
    setErrorMsg(null);
    setLoadingDemo(true);
    try {
      const res = await fetch("/api/demo/load", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? "Failed to load demo workspace");
        setLoadingDemo(false);
        return;
      }
      router.push("/app/dashboard");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Network error");
      setLoadingDemo(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F8FB] px-4 py-10">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8 flex items-center justify-between">
          <LeadPulseLogo />
          <Button
            type="button"
            variant="outline"
            onClick={handleLoadDemo}
            disabled={loadingDemo || isSubmitting}
          >
            {loadingDemo ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading CoolCare Demo...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 text-[#14B8A6]" />
                Load Demo Workspace (CoolCare AC Services)
              </>
            )}
          </Button>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8 rounded-2xl border border-[#E4E7EC] bg-white p-6 sm:p-8 shadow-sm">
            <h1 className="text-2xl font-bold text-[#101828]">Set up your AI Sales Receptionist</h1>
            <p className="mt-1 text-sm text-[#667085]">
              Your Telegram AI agent uses these details to answer enquiries accurately without inventing pricing or offers.
            </p>

            {errorMsg && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#344054]">
                    Business Name
                  </label>
                  <Input placeholder="CoolCare AC Services" {...register("name")} />
                  {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#344054]">Industry</label>
                  <Select {...register("industry")}>
                    <option value="AC Repair & HVAC Installation">AC Repair &amp; HVAC Installation</option>
                    <option value="Plumbing & Maintenance">Plumbing &amp; Maintenance</option>
                    <option value="Home & Commercial Cleaning">Home &amp; Commercial Cleaning</option>
                    <option value="Home Improvement & Renovation">Home Improvement &amp; Renovation</option>
                    <option value="Local Service Provider">Other Local Service Provider</option>
                  </Select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#344054]">
                  Services Offered (comma-separated)
                </label>
                <Input {...register("services")} />
                {errors.services && (
                  <p className="mt-1 text-xs text-red-600">{errors.services.message}</p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#344054]">
                    Target Customers
                  </label>
                  <Input {...register("target_customers")} />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#344054]">
                    Service Location
                  </label>
                  <Input placeholder="Bengaluru" {...register("location")} />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#344054]">
                    Min Deal Value
                  </label>
                  <Input type="number" {...register("typical_min_value")} />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#344054]">
                    Max Deal Value
                  </label>
                  <Input type="number" {...register("typical_max_value")} />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#344054]">Currency</label>
                  <Select {...register("currency")}>
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="AED">AED</option>
                    <option value="EUR">EUR (€)</option>
                  </Select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#344054]">
                    Preferred Language
                  </label>
                  <Select {...register("preferred_language")}>
                    <option value="English">English</option>
                    <option value="English / Hinglish">English / Hinglish</option>
                    <option value="Hindi">Hindi</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#344054]">
                    Preferred Tone
                  </label>
                  <Select {...register("preferred_tone")}>
                    <option value="Professional & Friendly">Professional &amp; Friendly</option>
                    <option value="Warm & Conversational">Warm &amp; Conversational</option>
                    <option value="Concise & Direct">Concise &amp; Direct</option>
                  </Select>
                </div>
              </div>

              <Button type="submit" variant="primary" className="w-full mt-2" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving Workspace...
                  </>
                ) : (
                  "Save Business & Launch Dashboard"
                )}
              </Button>
            </form>
          </div>

          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6">
              <h2 className="text-base font-semibold text-[#101828] flex items-center gap-2">
                <Bot className="h-5 w-5 text-[#14B8A6]" />
                Telegram Setup Guide
              </h2>
              <ol className="mt-4 space-y-3 text-sm text-[#475467]">
                <li className="flex items-start gap-2">
                  <span className="font-bold text-[#14B8A6] shrink-0">1.</span>
                  <span>
                    Create a bot via <strong>@BotFather</strong> on Telegram using{" "}
                    <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">/newbot</code>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-[#14B8A6] shrink-0">2.</span>
                  <span>
                    Add <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">TELEGRAM_BOT_TOKEN</code>{" "}
                    &amp; <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">TELEGRAM_BOT_USERNAME</code>{" "}
                    to your environment.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-[#14B8A6] shrink-0">3.</span>
                  <span>
                    Register your HTTPS webhook via{" "}
                    <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">
                      scripts/set-telegram-webhook.ts
                    </code>{" "}
                    or the Integrations page.
                  </span>
                </li>
              </ol>
              <div className="mt-5 rounded-xl bg-teal-50 p-3 text-xs text-teal-800 flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Every customer who starts your bot is automatically qualified and scored in Supabase.
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
