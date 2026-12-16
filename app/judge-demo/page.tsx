import Link from "next/link";
import { ArrowRight, Bot, CheckCircle2, ShieldCheck } from "lucide-react";
import { LeadPulseLogo } from "@/components/brand/logo";
import { JudgeDemoCredentialsCard } from "@/components/auth/judge-demo-credentials-card";

export const dynamic = "force-dynamic";

export default function JudgeDemoPage() {
  const botUsername = process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "").trim() || "";
  const telegramUrl = botUsername ? `https://t.me/${botUsername}?start=demo` : null;
  const judgeDemoPassword = process.env.JUDGE_DEMO_PUBLIC_PASSWORD?.trim() || null;

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#101828]">
      <header className="border-b border-[#E4E7EC] bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/">
            <LeadPulseLogo />
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-[#344054] hover:bg-[#F2F4F7]"
            >
              Login
            </Link>
            <Link
              href="/signup"
              className="rounded-lg bg-[#101828] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D2939]"
            >
              Create New Account
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6 shadow-sm sm:p-10">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
            <ShieldCheck className="h-3.5 w-3.5" />
            Judge Demo Access
          </span>

          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#101828] sm:text-3xl">
            Welcome to LeadPulse AI — Hackathon Judge Access
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[#475467] sm:text-base">
            Explore our AI-powered business growth platform through a fully configured
            demonstration business workspace.
          </p>

          <div className="mt-5 grid gap-2 rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-4 text-xs text-[#475467] sm:grid-cols-2">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#14B8A6]" />
              14 Synthetic Scored Leads &amp; Revenue Radar
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#14B8A6]" />
              Unified Inbox, Cash + UPI Payments &amp; Proofs
            </div>
          </div>

          <div className="mt-6">
            <JudgeDemoCredentialsCard
              email="whiteghostinj@gmail.com"
              password={judgeDemoPassword}
              showDirectLoginButton
            />
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/login?mode=judge"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#101828] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#1D2939] transition-colors"
            >
              Continue to Judge Login
              <ArrowRight className="h-4 w-4" />
            </Link>

            {telegramUrl ? (
              <a
                href={telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#14B8A6] bg-teal-50/70 px-5 py-3 text-sm font-semibold text-teal-900 hover:bg-teal-100/70 transition-colors"
              >
                <Bot className="h-4 w-4 text-[#14B8A6]" />
                Try AI Agent on Telegram
              </a>
            ) : (
              <Link
                href="/demo"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#D0D5DD] bg-white px-5 py-3 text-sm font-semibold text-[#344054] hover:bg-[#F9FAFB]"
              >
                <Bot className="h-4 w-4 text-[#14B8A6]" />
                Try AI Agent on Telegram
              </Link>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
