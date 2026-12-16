import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Bot,
  CheckCircle2,
  Clock,
  Inbox,
  MessageSquare,
  Radar,
  Send,
  Sparkles,
} from "lucide-react";
import { LeadPulseLogo } from "@/components/brand/logo";

export const dynamic = "force-dynamic";

export default function LandingPage() {
  const botUsername = process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "").trim() || "";
  const telegramUrl = botUsername ? `https://t.me/${botUsername}?start=demo` : null;

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#101828]">
      {/* 1. Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#E4E7EC] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center">
            <LeadPulseLogo />
          </Link>

          <nav className="hidden items-center gap-8 text-sm font-medium text-[#475467] md:flex">
            <a href="#features" className="hover:text-[#101828] transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[#101828] transition-colors">
              How it works
            </a>
            <a href="#pricing" className="hover:text-[#101828] transition-colors">
              Pricing
            </a>
            <Link href="/demo" className="hover:text-[#101828] transition-colors">
              Live Demo
            </Link>
            <Link href="/judge-demo" className="hover:text-[#101828] transition-colors font-semibold text-[#14B8A6]">
              Judge Demo
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-[#344054] hover:bg-[#F2F4F7] transition-colors"
            >
              Login
            </Link>
            <Link
              href="/signup"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#101828] px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-[#1D2939] transition-colors"
            >
              Get Started
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* 2. Hero */}
      <section className="relative overflow-hidden border-b border-[#E4E7EC] bg-gradient-to-b from-white via-[#F6F8FB] to-[#F6F8FB] pt-14 pb-20 sm:pt-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3.5 py-1 text-xs font-semibold text-teal-700 mb-6">
                <Sparkles className="h-3.5 w-3.5" />
                Turn Every Enquiry Into a Real Sales Opportunity
              </div>

              <h1 className="text-4xl font-bold tracking-tight text-[#101828] sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
                Stop Losing Leads.{" "}
                <span className="bg-gradient-to-r from-[#14B8A6] to-[#0891B2] bg-clip-text text-transparent">
                  Start Growing Revenue.
                </span>
              </h1>

              <p className="mt-5 text-lg leading-relaxed text-[#475467] max-w-xl">
                An intelligent AI sales assistant that understands customer enquiries,
                qualifies leads and helps businesses convert more opportunities.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#14B8A6] px-6 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0D9488] transition-all"
                >
                  Start Free
                  <ArrowRight className="h-4 w-4" />
                </Link>

                {telegramUrl ? (
                  <a
                    href={telegramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl border border-[#D0D5DD] bg-white px-6 py-3.5 text-sm font-semibold text-[#101828] shadow-sm hover:bg-[#F9FAFB] transition-all"
                  >
                    <Send className="h-4 w-4 text-[#14B8A6]" />
                    Try AI Agent on Telegram
                  </a>
                ) : (
                  <Link
                    href="/demo"
                    className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-sm font-medium text-amber-900 hover:bg-amber-100 transition-all"
                  >
                    <Bot className="h-4 w-4 text-amber-700" />
                    Telegram Bot Setup Required — View Demo
                  </Link>
                )}
              </div>

              {!telegramUrl && (
                <p className="mt-3 text-xs text-[#667085]">
                  Setup note: Configure <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px]">TELEGRAM_BOT_USERNAME</code> in environment variables to enable the direct Telegram bot link.
                </p>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-6 text-xs font-medium text-[#667085]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#14B8A6]" />
                  Live Telegram AI Agent
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#14B8A6]" />
                  100-Point Explainable Scoring
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#14B8A6]" />
                  Instant Human Takeover
                </span>
              </div>
            </div>

            {/* Polished Dashboard Preview */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-[#E4E7EC] bg-white p-4 shadow-[0_20px_50px_rgba(16,24,40,0.08)]">
                <div className="flex items-center justify-between border-b border-[#F2F4F7] pb-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                    <span className="ml-2 text-xs font-medium text-[#667085]">
                      LeadPulse AI — CoolCare AC Services
                    </span>
                  </div>
                  <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700">
                    Illustrative Sample Preview
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3">
                    <p className="text-[11px] font-medium text-[#667085]">Hot Leads</p>
                    <p className="mt-1 text-xl font-bold text-[#101828]">18</p>
                    <p className="text-[11px] text-teal-600 font-medium">Score 75–100</p>
                  </div>
                  <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3">
                    <p className="text-[11px] font-medium text-[#667085]">Follow-ups Due</p>
                    <p className="mt-1 text-xl font-bold text-[#101828]">5</p>
                    <p className="text-[11px] text-amber-600 font-medium">Action needed</p>
                  </div>
                  <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3">
                    <p className="text-[11px] font-medium text-[#667085]">At-Risk Pipeline</p>
                    <p className="mt-1 text-xl font-bold text-[#101828]">₹91,500</p>
                    <p className="text-[11px] text-rose-600 font-medium">Est. potential</p>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-[#E4E7EC] bg-white p-3.5">
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="text-xs font-semibold text-[#101828] flex items-center gap-1.5">
                      <Send className="h-3.5 w-3.5 text-[#14B8A6]" />
                      Live Telegram Qualification
                    </span>
                    <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                      Score: 91 / Hot
                    </span>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="rounded-lg bg-[#F2F4F7] px-3 py-2 text-[#344054] max-w-[85%]">
                      Need 2 split ACs installed in Indiranagar before Saturday.
                    </div>
                    <div className="ml-auto rounded-lg bg-[#101828] px-3 py-2 text-white max-w-[85%]">
                      Got it! I&apos;ve noted 2x Split AC Installation in Indiranagar (urgent). May I have your name to book a callback?
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Problem & Solution */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="text-3xl font-bold tracking-tight text-[#101828]">
              One AI Brain, Multiple Channels, One Intelligent Dashboard
            </h2>
            <p className="mt-3 text-base text-[#475467]">
              Local service businesses often miss valuable enquiries due to slow after-hours replies and scattered follow-ups. LeadPulse AI acts as your 24/7 AI sales receptionist on Telegram (with WhatsApp Business API integration coming soon).
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-rose-200/70 bg-white p-6">
              <span className="inline-block rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
                The Problem
              </span>
              <h3 className="mt-3 text-lg font-semibold text-[#101828]">
                Scattered Enquiries &amp; Missed Follow-ups
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-[#475467]">
                <li>• Customers message after hours and never get a reply in time.</li>
                <li>• Owners cannot tell high-value urgent jobs apart from casual price checks.</li>
                <li>• Follow-ups slip through the cracks in chat threads and sticky notes.</li>
              </ul>
            </div>

            <div className="rounded-2xl border border-teal-200 bg-white p-6">
              <span className="inline-block rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
                The LeadPulse Solution
              </span>
              <h3 className="mt-3 text-lg font-semibold text-[#101828]">
                Instant AI Qualification &amp; Revenue Protection
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-[#475467]">
                <li>• Telegram AI agent replies in seconds in English, Hindi, or Hinglish.</li>
                <li>• Extracts service, urgency, location, and budget into a 100-point lead score.</li>
                <li>• Unified Inbox lets owners take over live chats anytime with one click.</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Features */}
      <section id="features" className="border-y border-[#E4E7EC] bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight text-[#101828]">
              Built for Real Local Service Teams
            </h2>
            <p className="mt-3 text-base text-[#475467]">
              Every feature connects directly to your Supabase database and Telegram bot.
            </p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Sparkles,
                title: "AI Lead Scoring",
                desc: "Explainable 100-point scoring across Purchase Intent, Urgency, Budget Fit, Engagement, and Completeness.",
              },
              {
                icon: Bot,
                title: "Telegram AI Agent",
                desc: "Natural conversational intake powered by Google Gemini with deterministic business rules and fallback.",
              },
              {
                icon: Clock,
                title: "Smart Follow-ups",
                desc: "Track overdue, due-today, and upcoming follow-ups with AI-drafted messages and WhatsApp click-to-chat.",
              },
              {
                icon: Radar,
                title: "Revenue Leakage Radar",
                desc: "Spots high-score leads with passed follow-up deadlines so high-value deals never go cold.",
              },
              {
                icon: Inbox,
                title: "Unified Inbox",
                desc: "3-column messaging workspace with live Telegram sync, customer intelligence, and AI/Human takeover.",
              },
              {
                icon: BarChart3,
                title: "Business Analytics",
                desc: "Real-time conversion funnel, source breakdown, score bands, and pipeline value computed from Supabase.",
              },
            ].map((feat) => (
              <div
                key={feat.title}
                className="rounded-2xl border border-[#E4E7EC] bg-[#F9FAFB] p-6 hover:border-[#14B8A6]/50 transition-colors"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-[#14B8A6]">
                  <feat.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-[#101828]">{feat.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#475467]">{feat.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. How It Works */}
      <section id="how-it-works" className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight text-[#101828]">How It Works</h2>
            <p className="mt-3 text-base text-[#475467]">
              Go from customer message to qualified, scored lead in under 60 seconds.
            </p>
          </div>

          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {[
              {
                step: "01",
                title: "Customer Messages Your Bot",
                desc: "Customers tap your Telegram link and send a natural-language enquiry in English, Hindi, or Hinglish.",
              },
              {
                step: "02",
                title: "Gemini Qualifies & Scores",
                desc: "The shared AI agent asks one smart question at a time, creates the lead in Supabase, and calculates its 100-point score.",
              },
              {
                step: "03",
                title: "You Review or Take Over",
                desc: "See the lead in your Dashboard and Unified Inbox. Switch to Human mode anytime to reply directly to Telegram.",
              },
            ].map((item) => (
              <div key={item.step} className="rounded-2xl border border-[#E4E7EC] bg-white p-6">
                <span className="text-xs font-bold tracking-wider text-[#14B8A6]">
                  STEP {item.step}
                </span>
                <h3 className="mt-2 text-lg font-semibold text-[#101828]">{item.title}</h3>
                <p className="mt-2 text-sm text-[#475467] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Telegram AI Demo Banner */}
      <section className="border-y border-[#E4E7EC] bg-[#101828] py-16 text-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-[#22D3EE]">
              <MessageSquare className="h-3.5 w-3.5" />
              Live Demonstration
            </div>
            <h2 className="mt-3 text-3xl font-bold tracking-tight">
              Experience the Telegram AI Sales Agent Yourself
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Test a real AC service enquiry with CoolCare AC Services. Watch the bot qualify your request, create a real lead in Supabase, and appear in the Unified Inbox.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {telegramUrl ? (
              <a
                href={telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-[#14B8A6] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#0D9488] transition-colors"
              >
                <Send className="h-4 w-4" />
                Chat on Telegram
              </a>
            ) : (
              <Link
                href="/demo"
                className="inline-flex items-center gap-2 rounded-xl bg-[#14B8A6] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#0D9488] transition-colors"
              >
                View Interactive Demo Guide
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* 7. Pricing */}
      <section id="pricing" className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight text-[#101828]">Simple SaaS Pricing</h2>
            <p className="mt-3 text-base text-[#475467]">
              Start free with no credit card required and scale effortlessly as your customer enquiries grow.
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              {
                name: "Starter",
                price: "₹0",
                period: "/month",
                desc: "For solo technicians & testing LeadPulse AI.",
                features: ["1 Telegram AI Bot", "Up to 100 leads/month", "100-point AI Lead Scoring", "Unified Inbox + Human Takeover"],
                cta: "Start Free",
                highlight: false,
              },
              {
                name: "Growth",
                price: "₹1,999",
                period: "/month",
                desc: "For growing local service teams.",
                features: ["Unlimited Leads", "Revenue Leakage Radar", "Follow-up & Campaign Studio", "Priority Gemini Qualification"],
                cta: "Get Started",
                highlight: true,
              },
              {
                name: "Scale",
                price: "₹4,999",
                period: "/month",
                desc: "For multi-location service businesses.",
                features: ["Multi-channel ready architecture", "WhatsApp API (Coming Soon)", "Custom Business Rules", "Dedicated Onboarding"],
                cta: "Start Free",
                highlight: false,
              },
            ].map((tier) => (
              <div
                key={tier.name}
                className={`rounded-2xl border p-6 ${
                  tier.highlight
                    ? "border-[#14B8A6] bg-white shadow-md ring-1 ring-[#14B8A6]/20"
                    : "border-[#E4E7EC] bg-white"
                }`}
              >
                <h3 className="text-lg font-semibold text-[#101828]">{tier.name}</h3>
                <p className="mt-1 text-sm text-[#667085]">{tier.desc}</p>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="text-3xl font-bold text-[#101828]">{tier.price}</span>
                  <span className="text-sm text-[#667085]">{tier.period}</span>
                </div>
                <ul className="mt-6 space-y-2.5 text-sm text-[#475467]">
                  {tier.features.map((f) => (
                    <li key={f} className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#14B8A6] shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Link
                  href="/signup"
                  className={`mt-6 block w-full rounded-xl py-2.5 text-center text-sm font-semibold transition-colors ${
                    tier.highlight
                      ? "bg-[#14B8A6] text-white hover:bg-[#0D9488]"
                      : "bg-[#101828] text-white hover:bg-[#1D2939]"
                  }`}
                >
                  {tier.cta}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. FAQ */}
      <section className="border-t border-[#E4E7EC] bg-white py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-center text-3xl font-bold tracking-tight text-[#101828]">
            Frequently Asked Questions
          </h2>
          <div className="mt-10 space-y-4">
            {[
              {
                q: "Does LeadPulse AI actually reply on Telegram?",
                a: "Yes. LeadPulse AI connects to the official Telegram Bot API via a secure webhook, processes messages with our shared Gemini agent engine, and stores every message and lead in Supabase.",
              },
              {
                q: "Can I take over a conversation from the AI?",
                a: "Yes. In the Unified Inbox, click the AI/Human toggle to switch to Human mode. Automatic AI replies pause immediately while your replies are sent directly to the customer on Telegram.",
              },
              {
                q: "Is WhatsApp Business API already integrated?",
                a: "Telegram is our first live conversational channel. The shared agent engine is designed for multi-channel reuse, and WhatsApp Business API integration is planned next; follow-ups currently support WhatsApp click-to-chat.",
              },
              {
                q: "How is the 100-point lead score calculated?",
                a: "Our backend combines AI-extracted intent and engagement signals with deterministic rules for Urgency, Budget Fit, and Information Completeness to produce an explainable score from 0 to 100.",
              },
            ].map((faq) => (
              <div key={faq.q} className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-5">
                <h3 className="text-sm font-semibold text-[#101828]">{faq.q}</h3>
                <p className="mt-1.5 text-sm text-[#475467]">{faq.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. Footer */}
      <footer className="border-t border-[#E4E7EC] bg-[#F6F8FB] py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
          <LeadPulseLogo />
          <p className="text-xs text-[#667085]">
            © {new Date().getFullYear()} LeadPulse AI. Built for local service businesses.
          </p>
          <div className="flex items-center gap-5 text-xs font-medium text-[#475467]">
            <Link href="/demo" className="hover:text-[#101828]">
              Live Demo
            </Link>
            <Link href="/login" className="hover:text-[#101828]">
              Login
            </Link>
            <Link href="/signup" className="hover:text-[#101828]">
              Signup
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
