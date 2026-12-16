# LeadPulse AI — Final Project Documentation

**Tagline:** Turn Every Enquiry Into a Real Sales Opportunity  
**Category:** AI-Powered Business Growth & Marketing Automation Platform  
**Hackathon:** AI/ML Buildathon 2026  
**Production URL:** https://leadpulse-ai-iota.vercel.app  
**GitHub Repository:** https://github.com/krishmishra846-alt/Buildathon  
**Telegram Bot:** https://t.me/Lead_Pu_Lse_bot?start=demo  

---

## Table of Contents

1. [01. Project Overview](#01-project-overview)
2. [02. Problem Statement](#02-problem-statement)
3. [03. Proposed Solution](#03-proposed-solution)
4. [04. System Architecture](#04-system-architecture)
5. [05. Technologies and Tools Used](#05-technologies-and-tools-used)
6. [06. Implementation Methodology](#06-implementation-methodology)
7. [07. AI/ML Model Details](#07-aiml-model-details)
8. [08. Dataset Information](#08-dataset-information)
9. [09. API Integrations](#09-api-integrations)
10. [10. Screenshots of the Application](#10-screenshots-of-the-application)
11. [11. Challenges Faced](#11-challenges-faced)
12. [12. Future Enhancements](#12-future-enhancements)

---

## 01. Project Overview

**LeadPulse AI** is a multi-tenant SaaS platform that helps small local service businesses (such as AC repair and HVAC installation, plumbing, electrical, cleaning, and home maintenance providers) convert incoming customer enquiries into structured, scored, and revenue-tracked sales opportunities.

Instead of letting enquiries sit unanswered across messaging apps, LeadPulse AI connects:

1. **A Telegram AI Sales Receptionist** (`@Lead_Pu_Lse_bot`) capable of handling text and voice-note enquiries in English, Hindi, and Hinglish.
2. **A Shared AI Agent Engine** backed by Google Gemini (`gemini-3.5-flash-lite`) with Zod structured validation and deterministic fallback rules.
3. **An Explainable 100-Point Lead Scoring Model** that prioritizes urgent, high-budget leads.
4. **A Multi-Tenant Business Dashboard & Unified Inbox** with per-business human takeover, smart follow-ups, and a Revenue Leakage Radar.
5. **A Deal, Installment, and Payment Verification System** supporting cash and UPI/bank proof review, automated payment reminders, and owner briefings.

- **Production Website:** https://leadpulse-ai-iota.vercel.app
- **Judge Demo Access:** https://leadpulse-ai-iota.vercel.app/judge-demo
- **Public GitHub Repository:** https://github.com/krishmishra846-alt/Buildathon
- **Public Telegram Bot:** https://t.me/Lead_Pu_Lse_bot?start=demo

---

## 02. Problem Statement

Local service businesses rely heavily on inbound enquiries from customers who expect fast responses. In day-to-day operations, small teams face recurring bottlenecks:

- **Channel fragmentation:** Enquiries arrive across phone calls, WhatsApp, and Telegram without a unified record.
- **Slow response times:** Technicians and owners on job sites cannot respond immediately, causing prospects to contact competitors.
- **Unstructured intake:** Key qualification details (service required, urgency, location, and budget) are buried in chat threads.
- **No prioritization:** Urgent, high-value installation jobs sit alongside low-intent price checks.
- **Inconsistent follow-ups:** Promised callbacks are forgotten, resulting in silent pipeline leakage.
- **Manual deal & payment confusion:** Negotiated discounts, cash advances, UPI transfers, and installment balances are tracked in notebooks or spreadsheets, causing disputes or missed collections.
- **No actionable analytics:** Business owners lack visibility into open pipeline versus confirmed deal value, collected cash/UPI, and overdue receivables.

---

## 03. Proposed Solution

LeadPulse AI provides an end-to-end operational workflow from initial customer message to final verified payment:

`Customer Enquiry (Text or Voice)` → `AI Understanding (Gemini + Zod)` → `Lead Qualification & Creation` → `Explainable 100-Point Scoring` → `Unified Inbox Visibility` → `Human Takeover` → `Owner-Confirmed Deal Conversion` → `Installment Scheduling` → `Automated D-4 to D0 Reminders` → `Telegram Payment Proof Upload & Owner Verification` → `Live Financial & Velocity Analytics`.

### Core Implemented Capabilities

1. **Intelligent Lead Management (`/app/leads`, `/app/leads/[id]`):** Searchable, filterable, sortable table and Kanban views, CSV import with preview, and full activity timelines.
2. **Telegram AI Sales Agent (`@Lead_Pu_Lse_bot`):** Asks one qualification question at a time, remembers prior answers, supports `/start`, `/help`, `/businesses`, `/switch`, `/currentbusiness`, `/mydeals`, `/payments`, `/balance`, `/pay`, `/status`, `/receipt`, `/support`, `/notifications`, and `/cancel`.
3. **Voice-to-Lead AI:** Recognizes Telegram `message.voice` and `message.audio`, downloads audio server-side, stores it in a private `conversation-media` bucket, transcribes via Gemini, and renders a signed-URL audio player in Unified Inbox.
4. **AI Lead Scoring:** Transparent 100-point breakdown (`Purchase Intent 30`, `Urgency 20`, `Budget Fit 20`, `Engagement 20`, `Information Completeness 10`).
5. **Unified Inbox (`/app/inbox`):** Three-column workspace with live message attribution (`Customer`, `LeadPulse AI`, `Owner`, `Automation`) and per-conversation `AI` / `Human` mode toggling.
6. **Smart Follow-ups (`/app/follow-ups`):** Overdue, Due Today, Upcoming, and Completed tabs in `Asia/Kolkata`, plus WhatsApp click-to-chat message preparation links.
7. **Revenue Leakage Radar (`/app/dashboard`):** Surfaces high-scoring open leads whose follow-up deadlines have passed, clearly labelled as estimated at-risk pipeline value.
8. **Deal & Payment Management:** Separates initial estimate, quoted amount, negotiated discount, final agreed deal value, cash/UPI/bank/card ledger, installment schedules, and immutable payment-method correction audit logs.
9. **Automated Payment Reminders (`/api/cron/payment-reminders`):** Daily Vercel Cron job (`04:30 UTC` / `10:00 AM IST`) sending D-4 through D0 reminders with UPI ID, QR image, and bank details when enabled, plus idempotency logs.
10. **Payment Proof Verification (`/app/payments/verification`):** Customers upload screenshots via Telegram `/pay`; owners inspect short-lived signed URLs and atomically approve or reject via PostgreSQL RPC.
11. **Business Analytics (`/app/analytics`):** Real-time Supabase calculations for conversion funnel, follow-up completion rate, lead velocity, and collection breakdown.
12. **AI Campaign Studio (`/app/campaign-studio`):** Generates service-grounded marketing drafts in English, Hindi, or Hinglish without inventing unsupported offers.

---

## 04. System Architecture

LeadPulse AI uses a server-first Next.js App Router architecture deployed on Vercel, backed by Supabase PostgreSQL, Auth, Storage, Google Gemini, and the Telegram Bot API.

![System Architecture Diagram](architecture/system-architecture.svg)

### Database Entity-Relationship Architecture

![Database ER Diagram](architecture/database-er-diagram.svg)

### Multi-Tenant & Security Architecture
- **Tenant Isolation:** Every business record, lead, conversation, message, payment, and storage object is scoped by `business_id` and enforced by Supabase Row Level Security (`public.is_business_owner(business_id)`).
- **Telegram Multi-Business Routing:** `telegram_customer_links` and `telegram_chat_context` allow one Telegram user (`@username` / numeric `telegram_user_id`) to interact independently with multiple businesses (`Ac wala` Judge Demo via `start=demo`, or any user workspace via `start=biz_<token>`).
- **Credential Isolation:** `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, and `CRON_SECRET` never reach client JavaScript.

---

## 05. Technologies and Tools Used

Exact versions from `package.json`:

| Layer | Technology / Package | Version | Role & Selection Rationale |
|---|---|---|---|
| Framework | `next` (App Router) | `16.5.1` | Full-stack SSR pages and secure API Route Handlers |
| UI Runtime | `react`, `react-dom` | `19.3.1` | Interactive client workspaces (Inbox, Leads, Dashboard) |
| Language | `typescript` | `^5` | End-to-end type safety across DB models, Zod schemas, and APIs |
| Styling | `tailwindcss`, `@tailwindcss/turbopack` | `4.3.3` | Utility-first navy/teal/mint commercial SaaS design system |
| Icons & Charts | `lucide-react`, `recharts` | `1.91.0`, `3.11.3` | Crisp SaaS iconography and responsive analytics charts |
| Forms & Schemas | `react-hook-form`, `@hookform/resolvers`, `zod` | `7.93.0`, `7.0.15`, `4.6.7` | Validated forms and strict AI/webhook payload parsing |
| Database & Auth | `@supabase/supabase-js`, `@supabase/ssr` | `2.120.0`, `0.12.7` | PostgreSQL, RLS, Auth sessions, Private Storage, Atomic RPCs |
| AI SDK | `@google/genai` (`gemini-3.5-flash-lite`) | `3.9.0` | Multilingual NLU, structured JSON extraction, audio transcription |
| Messaging | Official Telegram Bot API | HTTP Bot API | Webhooks, inline keyboards, `getFile`, `sendMessage`, `sendPhoto` |
| Hosting & Cron | Vercel + Vercel Cron | Production | Zero-downtime deployments and daily `04:30 UTC` reminder schedule |
| QA & Testing | `vitest`, `@playwright/test`, `@axe-core/playwright`, `eslint` | `3.2.7`, `1.x`, `4.x`, `^10` | Unit, live RLS integration, E2E browser, and WCAG accessibility tests |

---

## 06. Implementation Methodology

Development followed an iterative 15-stage engineering workflow designed for rapid hackathon delivery with strict production reliability gates:

![Implementation Methodology Flowchart](architecture/implementation-flowchart.svg)

1. **Requirement Analysis & Problem Selection:** Scoped to local service businesses losing enquiries and payment visibility.
2. **Product Planning & UI/UX Design:** Established a consistent navy (`#101828`), teal (`#14B8A6`), cyan (`#22D3EE`), and light-slate (`#F6F8FB`) design system.
3. **Database Architecture & Migrations:** Authored 10 incremental SQL migrations (`202612130001` through `202612140010`) with foreign keys, indexes, RLS policies, private storage buckets, and atomic RPCs.
4. **Frontend, Backend, & Auth Implementation:** Built public pages (`/`, `/demo`, `/judge-demo`, `/login`, `/signup`, `/onboarding`, `/forgot-password`, `/reset-password`) and authenticated workspace pages (`/app/*`).
5. **AI, Telegram, Voice & Payment Workflows:** Built the shared agent engine (`lib/agent/agent-engine.ts`), voice pipeline (`lib/telegram/voice.ts`), multi-business context router (`lib/telegram/context.ts`), and payment verification queue.
6. **Analytics, Testing, Deployment & Documentation:** Verified with `tsc --noEmit`, `eslint`, Vitest (`52/52`), Playwright (`19 passed`), deployed to Vercel, and documented end-to-end.

---

## 07. AI/ML Model Details

### Configured Model & SDK
- **Provider & SDK:** Google Gemini API via `@google/genai` (`^3.9.0`)
- **Configured Model:** `gemini-3.5-flash-lite` (via `GEMINI_MODEL` environment variable)
- **Responsibilities:**
  - Natural-language understanding across **English, Hindi, and Hinglish**
  - Structured extraction (`service_interest`, `quantity`, `urgency`, `location`, `budget`, `customer_name`, `missing_fields`, `recommended_action`)
  - **Voice-to-Lead Transcription:** Accepts Telegram `audio/ogg` (and `mp3`, `wav`, `m4a`, `webm`) inline audio bytes, transcribes speech, and extracts enquiry fields validated with `voiceExtractionSchema` (Zod)
  - Follow-up draft and Campaign Studio copy generation
  - **Deterministic Fallback:** When Gemini is unavailable or times out, the backend switches to a clearly labelled deterministic intake fallback so messages are never lost and false AI responses are never claimed.

### Explainable 100-Point Lead Scoring (`lib/ai/scoring.ts`)

| Category | Max Points | Signal Source |
|---|---:|---|
| Purchase Intent | 30 | Gemini intent signal + deterministic keyword/stage checks |
| Urgency | 20 | Extracted timeline (`immediate`, `this_week`, `this_month`, `exploring`) |
| Budget Fit | 20 | Stated budget / estimated value compared against business deal range |
| Engagement | 20 | Conversation depth and responsiveness |
| Information Completeness | 10 | Presence of name, contact/Telegram, service, location, timeline |
| **Total** | **100** | **Hot:** `75–100` · **Warm:** `50–74` · **Cold:** `0–49` |

> **Technical Honesty Note:** LeadPulse AI does **not** claim to have trained a proprietary machine learning model or to predict statistically calibrated conversion probabilities. The 100-point score is an **LLM-assisted explainable heuristic** combining Gemini contextual extraction with deterministic backend rules.

---

## 08. Dataset Information

LeadPulse AI operates on:

1. **Synthetic Judge Demonstration Dataset (`Ac wala`):** Created via `scripts/seed-judge-demo.ts` (`demo_seed_id`-tagged records: 14 synthetic AC service leads, 5 read-only sample conversations, 5 synthetic payments, installment schedules, and a placeholder receipt PNG labelled `SAMPLE — NOT A REAL PAYMENT RECEIPT`).
2. **User-Provided & Live Enquiry Data:** Business profiles, leads, conversations, and payment records entered by authenticated business owners or submitted by customers on Telegram.

- **Storage Format:** Relational PostgreSQL tables in Supabase with `jsonb` columns for `score_breakdown`, `intake_state`, and `conversation_messages.metadata`, plus private Supabase Storage buckets for binary audio and image evidence.
- **Disclosure:** The prototype uses synthetic demonstration records and business-provided operational data. It does **not** claim to train a proprietary model on a large labelled conversion dataset.

---

## 09. API Integrations

1. **Supabase (PostgreSQL, Auth, Storage, RPC):**
   - Email/password authentication (`@supabase/ssr` cookies + `/auth/callback`).
   - Row Level Security enforcing `is_business_owner(business_id)`.
   - Private buckets (`payment-qr-codes`, `payment-evidence`, `conversation-media`) served only via short-lived signed URLs.
   - Atomic `approve_payment_verification_request` PostgreSQL RPC preventing double approval or duplicate UTRs.
2. **Google Gemini API (`@google/genai`):**
   - Text & audio structured JSON generation with Zod validation and fallback handling.
3. **Official Telegram Bot API (`@Lead_Pu_Lse_bot`):**
   - `POST /api/telegram/webhook` authenticated via `X-Telegram-Bot-Api-Secret-Token` and deduplicated by `update_id`.
   - Uses `getFile`, `sendMessage`, `sendPhoto`, `answerCallbackQuery`, and `setMyCommands` (14 registered commands).
4. **Internal Next.js Route Handlers (`app/api/`):**
   - Business & Onboarding (`/api/business/*`), Leads & Deals (`/api/leads/*`), Inbox & Media (`/api/inbox/*`), Payments & Verifications (`/api/payments/*`), Follow-ups (`/api/follow-ups`), Campaigns (`/api/campaigns`), Integrations (`/api/integrations/telegram/status`), Demo Restore (`/api/demo/restore-judge`), and Cron (`/api/cron/payment-reminders`).
5. **WhatsApp Click-to-Chat:**
   - Implemented strictly as a pre-filled `wa.me` message-preparation link on Follow-ups, **not** an automated WhatsApp Business API integration.

---

## 10. Screenshots of the Application

All screenshots below were captured from the live production deployment (`https://leadpulse-ai-iota.vercel.app`) using sanitized synthetic demonstration data.

![Landing Page](screenshots/landing.png)
*Figure 1: Public SaaS Landing Page (`/`) featuring LeadPulse AI positioning, Telegram demo CTA, and Judge Demo navigation.*

![Live Demo Page](screenshots/demo.png)
*Figure 2: Public Live Demo Page (`/demo`) explaining Telegram qualification and dashboard synchronization.*

![Judge Demo Access](screenshots/judge-demo.png)
*Figure 3: Hackathon Judge Access Page (`/judge-demo`) displaying `whiteghostinj@gmail.com` and the `Ac wala` workspace.*

![Dual-Mode Login](screenshots/login.png)
*Figure 4: Dual-Mode Login Page (`/login?mode=judge`) supporting both Judge Demo login and independent user accounts.*

![Public Signup](screenshots/signup.png)
*Figure 5: Open Public Registration (`/signup`) allowing any visitor to create an independent business workspace.*

![Business Dashboard](screenshots/dashboard.png)
*Figure 6: Business Overview Dashboard (`/app/dashboard`) showing KPIs, Open Pipeline, Confirmed Deal Value, Amount Collected, Outstanding Receivables, and Revenue Leakage Radar.*

![Lead Management](screenshots/leads.png)
*Figure 7: Lead Management Workspace (`/app/leads`) with search, filters, Table/Kanban toggle, and CSV import.*

![Lead Detail and Financial Panel](screenshots/lead-detail.png)
*Figure 8: Individual Lead Detail (`/app/leads/[id]`) showing Explainable AI Score breakdown, Cash + UPI payment ledger, and installment schedule.*

![Unified Inbox](screenshots/inbox.png)
*Figure 9: Three-Column Unified Inbox (`/app/inbox`) with conversation list, AI/Human takeover toggle, voice playback support, and customer intelligence.*

![Follow-ups Workspace](screenshots/follow-ups.png)
*Figure 10: Follow-ups Management (`/app/follow-ups`) organized into Overdue, Due Today, Upcoming, and Completed tabs in `Asia/Kolkata`.*

![Business Analytics](screenshots/analytics.png)
*Figure 11: Business Analytics (`/app/analytics`) displaying follow-up completion rate, lead velocity, and collection breakdown.*

![Payment Verification Queue](screenshots/payments-verification.png)
*Figure 12: Payment Verification Queue (`/app/payments/verification`) for reviewing customer-submitted Telegram payment screenshots before ledger approval.*

![Campaign Studio](screenshots/campaign-studio.png)
*Figure 13: AI Campaign Studio (`/app/campaign-studio`) for generating multilingual marketing drafts grounded in configured business services.*

![Integrations Page](screenshots/integrations.png)
*Figure 14: Integrations Page (`/app/integrations`) showing live Telegram bot/webhook status, deep-link rotation, and clearly labelled future WhatsApp integration.*

![Settings Page](screenshots/settings.png)
*Figure 15: Settings Page (`/app/settings`) for business profile, UPI QR & bank details, Owner Telegram Daily Briefing, and Judge Demo restoration.*

---

## 11. Challenges Faced

1. **Multi-Business Telegram Context Isolation:**
   - *Problem:* A single Telegram user interacting with two businesses (`Huwuah` and `Ac wala`) through one shared bot caused context overlap when routing only by `telegram_chat_id`.
   - *Fix:* Added `telegram_customer_links`, `telegram_chat_context`, per-business unique constraint `(business_id, channel, external_chat_id)` on `conversations`, and explicit `/businesses`, `/switch`, and `/currentbusiness` commands (`202612130008_multi_business_isolation.sql`). Verified via isolation tests.
2. **Telegram Voice Note `fetch failed` Error:**
   - *Problem:* Voice notes failed in production with raw `"fetch failed"` forwarded to the customer and no stored audio for Inbox playback.
   - *Fix:* Added retry/timeout handling in `lib/telegram/client.ts`, staged error logging and private `conversation-media` storage upload in `lib/telegram/voice.ts`, `/api/inbox/media` signed-URL playback + transcription retry, and `VoiceMessagePlayer` in Unified Inbox. Verified via `tests/voice-pipeline.test.ts`.
3. **Deal Conversion & Cash vs. UPI Reconciliation:**
   - *Problem:* A ₹24,000 deal with ₹5,000 Cash + ₹5,000 UPI needed owner-confirmed conversion independent of full payment and accurate method classification.
   - *Fix:* Implemented owner-confirmed deal conversion (`/api/leads/[id]/deal`), immutable payment-method correction (`/api/leads/[id]/payments/[paymentId]/correct-method`), and atomic `approve_payment_verification_request` RPC. Verified via unit and live integration tests.
4. **Judge Demo Schema Mismatches Caught During QA:**
   - *Problem:* Initial `seed:judge-demo` failed on `score` (actual column: `lead_score`) and silently skipped sample conversations due to `last_message_preview` / `customer_username` (actual column: `external_username`).
   - *Fix:* Corrected column mappings in `lib/judge-demo.ts`, surfaced insert errors instead of silently skipping, and added `convCount === 5` assertions in `tests/integration/live-security-and-db.test.ts`.

---

## 12. Future Enhancements

- **WhatsApp Business Cloud API:** Connect Meta's official WhatsApp webhook directly to the existing `handleAgentMessage()` engine.
- **Automated Payment Gateway Webhooks:** Integrate Razorpay or Stripe for instant server-verified settlement without manual screenshot review.
- **Calibrated ML Conversion Scoring:** Train a supervised conversion-probability model once sufficient verified real-world deal outcomes are collected.
- **Multi-User Team Collaboration & Dispatch:** Role-based technician/salesperson accounts and calendar slot booking.
- **Expanded Regional Voice & Language Support:** Additional Indian languages and automated campaign publishing.
