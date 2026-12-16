import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  Database,
  Inbox,
  Send,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { LeadPulseLogo } from "@/components/brand/logo";

export const dynamic = "force-dynamic";

export default function DemoPage() {
  const botUsername = process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "").trim() || "";
  const hasBotToken = Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
  const telegramUrl = botUsername ? `https://t.me/${botUsername}?start=demo` : null;

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#101828]">
      <header className="border-b border-[#E4E7EC] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/">
            <LeadPulseLogo />
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#475467] hover:text-[#101828]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back Home
            </Link>
            <Link
              href="/signup"
              className="rounded-lg bg-[#14B8A6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D9488]"
            >
              Open Dashboard
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700 border border-teal-200">
            <Sparkles className="h-3.5 w-3.5" />
            Live Product Walkthrough
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
            How LeadPulse AI Qualifies Customers on Telegram
          </h1>
          <p className="mt-3 text-base text-[#475467]">
            Every Telegram message hits our shared AI Agent Engine, updates structured intake state in Supabase, scores the lead on a 100-point rubric, and syncs live to the Unified Inbox.
          </p>
        </div>

        {/* Telegram Integration Status Card */}
        <div className="mt-8 rounded-2xl border border-[#E4E7EC] bg-white p-6 shadow-sm">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-semibold text-[#101828] flex items-center gap-2">
                <Bot className="h-5 w-5 text-[#14B8A6]" />
                Telegram Bot Integration Status
              </h2>
              <p className="mt-1 text-sm text-[#475467]">
                {telegramUrl && hasBotToken ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                    <CheckCircle2 className="h-4 w-4" />
                    Configured for @{botUsername} (demo workspace: CoolCare AC Services)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-amber-700 font-medium">
                    <ShieldAlert className="h-4 w-4" />
                    Bot credentials not yet configured in environment variables
                  </span>
                )}
              </p>
            </div>

            {telegramUrl ? (
              <a
                href={telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-[#14B8A6] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0D9488]"
              >
                <Send className="h-4 w-4" />
                Try AI on Telegram (@{botUsername})
              </a>
            ) : (
              <Link
                href="/app/integrations"
                className="inline-flex items-center gap-2 rounded-xl border border-[#D0D5DD] bg-white px-5 py-3 text-sm font-semibold text-[#101828] hover:bg-[#F9FAFB]"
              >
                Open Integrations Setup
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>

        {/* Sample Conversation + Qualification Breakdown */}
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 rounded-2xl border border-[#E4E7EC] bg-white p-6">
            <h3 className="text-base font-semibold text-[#101828]">
              Example Customer Qualification Flow
            </h3>
            <p className="mt-1 text-xs text-[#667085]">
              Illustrative conversation showing how Gemini asks one question at a time without repeating already-provided details.
            </p>

            <div className="mt-5 space-y-3 text-sm">
              <div className="rounded-xl bg-[#F2F4F7] p-3.5 max-w-[85%]">
                <p className="text-[11px] font-semibold text-[#667085] mb-1">Customer (Telegram)</p>
                Hi, mera split AC cooling nahi kar raha hai Indiranagar mein.
              </div>
              <div className="ml-auto rounded-xl bg-[#101828] text-white p-3.5 max-w-[85%]">
                <p className="text-[11px] font-semibold text-[#22D3EE] mb-1">LeadPulse AI (CoolCare AC Services)</p>
                Hi! Welcome to CoolCare AC Services. I can help arrange an AC repair &amp; cooling check in Indiranagar. How urgent is this — do you need a technician today or this week?
              </div>
              <div className="rounded-xl bg-[#F2F4F7] p-3.5 max-w-[85%]">
                <p className="text-[11px] font-semibold text-[#667085] mb-1">Customer (Telegram)</p>
                Today if possible! Budget around ₹2,500. My name is Aman.
              </div>
              <div className="ml-auto rounded-xl bg-[#101828] text-white p-3.5 max-w-[85%]">
                <p className="text-[11px] font-semibold text-[#22D3EE] mb-1">LeadPulse AI</p>
                Thank you, Aman! I&apos;ve recorded your urgent Split AC repair enquiry in Indiranagar (est. budget ₹2,500). Our team has been notified and will reach out shortly. Reply &ldquo;human&rdquo; anytime to speak directly with our manager.
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6">
              <h3 className="text-base font-semibold text-[#101828] flex items-center gap-2">
                <Database className="h-4 w-4 text-[#14B8A6]" />
                Automated Lead Extraction
              </h3>
              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[#667085]">Service</dt>
                  <dd className="font-medium">Emergency AC Repair</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#667085]">Urgency</dt>
                  <dd className="font-medium text-rose-600">Immediate (20/20)</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#667085]">Location</dt>
                  <dd className="font-medium">Indiranagar</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#667085]">Budget Fit</dt>
                  <dd className="font-medium">₹2,500 (18/20)</dd>
                </div>
                <div className="flex justify-between border-t border-[#F2F4F7] pt-2.5">
                  <dt className="font-semibold">Calculated Score</dt>
                  <dd className="font-bold text-rose-600">86 / 100 (Hot)</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6">
              <h3 className="text-base font-semibold text-[#101828] flex items-center gap-2">
                <Inbox className="h-4 w-4 text-[#14B8A6]" />
                Appears Instantly in Dashboard
              </h3>
              <p className="mt-2 text-sm text-[#475467]">
                As soon as the customer finishes qualification, the conversation and lead appear in your Unified Inbox. Switch to Human mode to reply straight to their Telegram chat.
              </p>
              <Link
                href="/signup"
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#14B8A6] hover:underline"
              >
                Create workspace &amp; load demo leads
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
