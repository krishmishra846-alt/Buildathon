# LeadPulse AI

**Turn Every Enquiry Into a Real Sales Opportunity.**

[![Production](https://img.shields.io/badge/Production-Vercel-101828?style=flat-square&logo=vercel)](https://leadpulse-ai-iota.vercel.app)
[![Telegram Bot](https://img.shields.io/badge/Telegram-@Lead__Pu__Lse__bot-14B8A6?style=flat-square&logo=telegram)](https://t.me/Lead_Pu_Lse_bot?start=demo)
[![Next.js](https://img.shields.io/badge/Next.js-16.5.1-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL%20%2B%20RLS-3ECF8E?style=flat-square&logo=supabase)](https://supabase.com/)
[![Gemini](https://img.shields.io/badge/Google%20Gemini-3.5%20Flash%20Lite-4285F4?style=flat-square&logo=google)](https://ai.google.dev/)

- **Live Production Website:** https://leadpulse-ai-iota.vercel.app
- **Hackathon Judge Demo Access:** https://leadpulse-ai-iota.vercel.app/judge-demo
- **Public Telegram AI Agent:** https://t.me/Lead_Pu_Lse_bot?start=demo
- **Public GitHub Repository:** https://github.com/krishmishra846-alt/Buildathon
- **Final Project Documentation PDF:** [docs/LeadPulse_AI_Final_Project_Documentation.pdf](docs/LeadPulse_AI_Final_Project_Documentation.pdf) ([Markdown source](docs/LeadPulse_AI_Final_Project_Documentation.md))

---

## Table of Contents

- [Product Introduction](#product-introduction)
- [The Problem](#the-problem)
- [Our Solution](#our-solution)
- [Key Features](#key-features)
- [Screenshots](#screenshots)
- [Technology Stack](#technology-stack)
- [Architecture](#architecture)
- [Database Design](#database-design)
- [AI Methodology](#ai-methodology)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Deployment](#deployment)
- [Testing](#testing)
- [Demo Access](#demo-access)
- [Security](#security)
- [Known Limitations](#known-limitations)
- [Future Enhancements](#future-enhancements)
- [Project Structure](#project-structure)
- [License](#license)

---

## Product Introduction

**LeadPulse AI** is a multi-tenant SaaS business growth and lead conversion platform built for local service businesses (AC repair & HVAC, plumbing, cleaning, and home maintenance). It combines:

- **Telegram AI Sales Receptionist** (text + voice notes in English, Hindi, and Hinglish)
- **Explainable 100-Point Lead Scoring**
- **Unified Inbox with Per-Business Human Takeover**
- **Smart Follow-ups & Revenue Leakage Radar**
- **Deal Conversion, Installments, Payment Reminders & Screenshot Verification**
- **Owner Daily Business Briefing & Live Analytics**

---

## The Problem

Small local service providers receive customer enquiries across messaging apps and calls, but lose revenue because of:

1. **Delayed or missed replies** when technicians are on-site.
2. **Unstructured chat histories** with no tracking of service type, urgency, location, or budget.
3. **No lead prioritization** — high-value urgent enquiries sit mixed with casual price checks.
4. **Forgotten follow-ups** leading to silent pipeline leakage.
5. **Manual payment tracking** where discounts, cash advances, UPI transfers, and installments get confused.

---

## Our Solution

LeadPulse AI acts as an always-on AI sales receptionist backed by a business-owner intelligence dashboard:

```
Customer Enquiry (Telegram Text / Voice)
  → Shared AI Agent Engine (Gemini + Zod + Deterministic Rules)
  → Lead Creation & Explainable 100-Point Scoring
  → Unified Inbox (AI Mode ↔ Human Takeover)
  → Smart Follow-ups & Revenue Leakage Radar
  → Owner-Confirmed Deal Conversion & Installment Plan
  → Automated Payment Reminders (D-4 to D0) & Screenshot Verification
  → Live Business & Collection Analytics
```

---

## Key Features

- **Telegram AI Agent (`@Lead_Pu_Lse_bot`)**: Multi-tenant bot supporting business-scoped deep links (`?start=<token>` and reserved `?start=demo`), `/businesses`, `/switch`, `/currentbusiness`, plus customer payment commands (`/mydeals`, `/payments`, `/balance`, `/pay`, `/status`, `/receipt`, `/support`, `/notifications`).
- **Voice-to-Lead AI**: Downloads Telegram `voice`/`audio` notes server-side, validates magic bytes & duration, stores audio in a private `conversation-media` Supabase Storage bucket, transcribes & extracts fields via Gemini, and provides signed-URL audio playback + retry in Unified Inbox.
- **Unified Inbox with Human Takeover**: Three-column workspace (Conversations, Live Chat + Voice Player, Customer Intelligence) with per-conversation `AI` / `Human` mode toggle.
- **Explainable Lead Scoring**: 100-point heuristic breakdown (`Purchase Intent 30`, `Urgency 20`, `Budget Fit 20`, `Engagement 20`, `Information Completeness 10`) with Hot (`75–100`), Warm (`50–74`), and Cold (`0–49`) bands.
- **Revenue Leakage Radar**: Surfaces high-scoring open leads with overdue follow-ups and displays estimated at-risk pipeline value.
- **Deal & Payment Management**: Tracks initial estimate, quoted amount, negotiated discount, final agreed value, cash/UPI/bank/card ledger, custom installment schedules, payment method correction with immutable audit logs, and owner-approved screenshot verification (`payment-evidence` private bucket + atomic PostgreSQL RPC).
- **Automated Daily Payment Reminders & Owner Briefing**: Scheduled Vercel Cron (`/api/cron/payment-reminders` at `04:30 UTC` / `10:00 AM IST`) with idempotent `payment_reminder_logs` and `daily_briefing_logs`.
- **Campaign Studio & Analytics**: Gemini-assisted campaign copy drafting and Supabase-backed conversion, velocity, and collection analytics.

---

## Screenshots

All screenshots below use synthetic demonstration data.

| Landing Page | Business Dashboard |
|---|---|
| ![Landing Page](docs/screenshots/landing.png) | ![Business Dashboard](docs/screenshots/dashboard.png) |

| Judge Demo Access | Dual-Mode Login |
|---|---|
| ![Judge Demo](docs/screenshots/judge-demo.png) | ![Login](docs/screenshots/login.png) |

| Lead Pipeline | Lead Detail & Financial Panel |
|---|---|
| ![Leads](docs/screenshots/leads.png) | ![Lead Detail](docs/screenshots/lead-detail.png) |

| Unified Inbox | Business Analytics |
|---|---|
| ![Unified Inbox](docs/screenshots/inbox.png) | ![Analytics](docs/screenshots/analytics.png) |

| Follow-ups | Payment Verification Queue |
|---|---|
| ![Follow-ups](docs/screenshots/follow-ups.png) | ![Payment Verification](docs/screenshots/payments-verification.png) |

| Campaign Studio | Settings & Payment Config |
|---|---|
| ![Campaign Studio](docs/screenshots/campaign-studio.png) | ![Settings](docs/screenshots/settings.png) |

---

## Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | Next.js `16.5.1` (App Router), React `19.3.1`, TypeScript `5` | SSR pages, layouts, and API Route Handlers |
| Styling & UI | Tailwind CSS `4.3.3`, Lucide React `1.91.0`, Recharts `3.11.3` | Responsive SaaS UI, icons, and analytics charts |
| Forms & Validation | React Hook Form `7.93.0`, Zod `4.6.7` | Client forms and strict server/AI JSON validation |
| Backend & DB | Supabase PostgreSQL, Supabase Auth, Supabase Storage (`@supabase/supabase-js` `2.120.0`, `@supabase/ssr` `0.12.7`) | Multi-tenant RLS, auth sessions, private media buckets, atomic RPCs |
| AI Engine | Google Gemini (`@google/genai` `3.9.0`, `gemini-3.5-flash-lite`) | Multilingual NLU, structured extraction, voice transcription, follow-ups |
| Messaging | Official Telegram Bot API | Webhook updates, inline keyboards, media downloads, reminders |
| Hosting & QA | Vercel, Vercel Cron, Vitest `3.2.7`, Playwright, `@axe-core/playwright` | Production hosting, scheduled jobs, unit/integration/E2E tests |

---

## Architecture

```mermaid
flowchart LR
  C["Customer on Telegram"] -->|"Text / Voice / Payment Proof"| TG["Telegram Bot API"]
  TG -->|"POST /api/telegram/webhook"| WH["Next.js Webhook Handler"]
  WH -->|"Context & Isolation"| CTX["telegram_chat_context & links"]
  WH -->|"Audio / Image"| ST["Supabase Storage (Private Buckets)"]
  WH -->|"Enquiry / Transcript"| AE["Shared AI Agent Engine (lib/agent/agent-engine.ts)"]
  AE -->|"Structured JSON + Zod"| GM["Google Gemini API (gemini-3.5-flash-lite)"]
  AE -->|"Leads, Scores, Messages"| DB["Supabase PostgreSQL + RLS"]
  O["Business Owner (Next.js App)"] -->|"Authenticated API Routes"| DB
  O -->|"Signed URLs"| ST
  CRON["Vercel Cron (04:30 UTC / 10:00 IST)"] -->|"Bearer CRON_SECRET"| WH2["/api/cron/payment-reminders"]
  WH2 --> TG
  WH2 --> DB
```

---

## Database Design

Schema migrations live in `supabase/migrations/` (`202612130001` through `202612140010`):

- **Core Multi-Tenant Tables:** `businesses` (`owner_id`, `entry_token`, `is_demo`, `is_system_managed`), `leads` (`lead_score`, `score_band`, `score_breakdown`, deal/discount fields), `lead_activities`, `conversations`, `conversation_messages`, `channel_connections`.
- **Telegram Routing & Deduplication:** `telegram_updates` (`update_id` deduplication), `telegram_customer_links`, `telegram_chat_context`, `owner_telegram_links`.
- **Financial & Verification Ledger:** `payments`, `payment_installments`, `payment_verification_requests`, `payment_verification_evidence`, `payment_audit_logs`, `payment_reminder_logs`, `deal_thank_you_logs`, `business_payment_settings`.
- **Automation & Growth:** `follow_up_drafts`, `campaign_drafts`, `daily_briefing_logs`.
- **Private Storage Buckets:** `payment-qr-codes`, `payment-evidence`, `conversation-media` (`public = false` with owner-scoped `storage.objects` RLS).

---

## AI Methodology

- **Structured Extraction:** `lib/agent/agent-engine.ts` and `lib/telegram/voice.ts` call `@google/genai` (`gemini-3.5-flash-lite`) with strict Zod schemas (`voiceExtractionSchema`, agent response schema) and deterministic fallback handling if Gemini is unavailable.
- **Explainable Lead Scoring (`lib/ai/scoring.ts`):** Combines Gemini intent/engagement signals with deterministic backend rules across 5 components (`Purchase Intent 30`, `Urgency 20`, `Budget Fit 20`, `Engagement 20`, `Information Completeness 10`).
- **Important Note:** The 100-point scoring system is an **LLM-assisted explainable heuristic**, not a statistically calibrated conversion-probability model trained on historical outcome datasets.

---

## Getting Started

1. **Clone the repository:**
   ```bash
   git clone https://github.com/krishmishra846-alt/Buildathon.git
   cd Buildathon
   ```
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Configure environment variables:**
   ```bash
   cp .env.example .env.local
   ```
   Fill in your Supabase, Gemini, Telegram, and Cron keys in `.env.local`.
4. **Apply Supabase migrations:**
   Run the SQL files in `supabase/migrations/` in order (`202612130001` through `202612140010`) in your Supabase SQL Editor.
5. **Run locally:**
   ```bash
   npm run dev
   ```
6. **Optional — Provision the Judge Demo Workspace:**
   ```bash
   npm run seed:judge-demo
   ```

---

## Environment Variables

| Variable | Side | Description |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public / Server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public / Server | Supabase anon/publishable key (enforces RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** | Admin operations, webhooks, cron, and signed URLs |
| `GEMINI_API_KEY` | **Server-only** | Google Gemini API key |
| `GEMINI_MODEL` | **Server-only** | Configured model (default: `gemini-3.5-flash-lite`) |
| `TELEGRAM_BOT_TOKEN` | **Server-only** | BotFather token for `@Lead_Pu_Lse_bot` |
| `TELEGRAM_BOT_USERNAME` | Server / Public CTA | Telegram bot username without `@` |
| `TELEGRAM_WEBHOOK_SECRET` | **Server-only** | Validated via `X-Telegram-Bot-Api-Secret-Token` |
| `CRON_SECRET` | **Server-only** | Bearer secret authorizing `/api/cron/payment-reminders` |
| `NEXT_PUBLIC_APP_URL` | Public / Server | Deployed base URL for callbacks and deep links |

---

## Deployment

LeadPulse AI is deployed on **Vercel** at **https://leadpulse-ai-iota.vercel.app**, with `vercel.json` scheduling `/api/cron/payment-reminders` daily at `30 4 * * *` (`04:30 UTC` / `10:00 AM IST`).

Register the Telegram webhook against production:
```bash
curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://leadpulse-ai-iota.vercel.app/api/telegram/webhook","secret_token":"<TELEGRAM_WEBHOOK_SECRET>","allowed_updates":["message","callback_query"]}'
```

---

## Testing

Verified commands and latest observed results:

```bash
npm run typecheck         # tsc --noEmit -> 0 errors
npm run lint              # eslint -> 0 errors, 0 warnings
npm test                  # Vitest -> 12/12 files, 52/52 tests passed
npm run test:integration  # Live Supabase RLS, Storage, API Auth & Ac wala reconciliation -> 4/4 passed
npm run test:e2e          # Playwright Desktop (1440x900) & Mobile (390x844) + axe-core -> 19 passed, 1 intentional mobile skip
```

---

## Demo Access

- **Judge Demo Portal:** https://leadpulse-ai-iota.vercel.app/judge-demo (navigates to `/login?mode=judge` with `whiteghostinj@gmail.com` prefilled for the `Ac wala` workspace; password is never committed to source code and is shared separately).
- **Normal Open Registration:** Any visitor can register independently at https://leadpulse-ai-iota.vercel.app/signup and create their own isolated business workspace via `/onboarding`.
- **Public Telegram Bot:** https://t.me/Lead_Pu_Lse_bot?start=demo (no website signup required).

---

## Security

- **PostgreSQL Row Level Security (RLS)** on all business, lead, conversation, and payment tables.
- **Private Storage Buckets** (`payment-qr-codes`, `payment-evidence`, `conversation-media`) accessed only via owner-authorized short-lived signed URLs.
- **Atomic Payment Verification RPC** (`approve_payment_verification_request`) preventing double approvals and duplicate UTR settlement.
- **Strict Webhook & Cron Auth** (`X-Telegram-Bot-Api-Secret-Token` and `Authorization: Bearer CRON_SECRET`).

---

## Known Limitations

- **WhatsApp Business API** is not yet connected (only WhatsApp click-to-chat message-preparation links are implemented).
- **Automated Bank/UPI Settlement** is unavailable without a payment gateway; manual UPI/bank transfers require owner review and approval.
- **Heuristic Lead Score:** The 100-point score is an explainable rule + LLM signal heuristic, not a trained conversion-probability model.
- **Single Cron Window:** Daily reminders run at `04:30 UTC` (`10:00 AM IST`) via Vercel Cron.

---

## Future Enhancements

- Official WhatsApp Business Cloud API integration reusing `lib/agent/agent-engine.ts`.
- Verified payment gateway webhooks (Razorpay / Stripe) for automated settlement confirmation.
- Outcome-calibrated ML lead scoring trained on verified conversion histories.
- Multi-user team roles and calendar/technician dispatch scheduling.

---

## Project Structure

```text
├── app/
│   ├── api/                 # Next.js API Route Handlers (Telegram, AI, Leads, Payments, Inbox, Cron)
│   ├── app/                 # Authenticated SaaS workspace pages (/app/dashboard, leads, inbox, etc.)
│   ├── judge-demo/          # Public Hackathon Judge Access page
│   ├── login/, signup/, onboarding/, forgot-password/, reset-password/
│   └── page.tsx             # Public SaaS landing page
├── components/              # Reusable UI, charts, inbox, leads, payments, and settings components
├── docs/                    # Architecture, QA reports, Judge Demo guide, and sanitized screenshots
├── lib/                     # AI agent engine, scoring, Telegram client/voice/context, revenue, Supabase helpers
├── scripts/                 # seed-judge-demo.ts and factory-reset.ts
├── supabase/migrations/     # PostgreSQL schema, RLS policies, RPCs, and private storage buckets
└── tests/                   # Vitest unit/integration tests and Playwright E2E/accessibility specs
```

---

## License

No open-source `LICENSE` file has been added to this repository yet. All rights are currently reserved by the repository owner pending selection of an open-source license (e.g., MIT or Apache-2.0) after the hackathon evaluation.
