# LeadPulse AI — Final Hackathon Project Documentation

**Production URL:** https://leadpulse-ai-iota.vercel.app  
**Telegram Bot:** https://t.me/Lead_Pu_Lse_bot?start=demo (`@Lead_Pu_Lse_bot`)

---

## 01. Project Overview
**LeadPulse AI** (*"Turn Every Enquiry Into a Real Sales Opportunity"*) is an AI-powered sales receptionist, lead intelligence, and payment verification platform built for local service businesses (AC repair & HVAC, plumbing, cleaning, home improvement).

---

## 02. Problem Statement
Local service businesses receive customer enquiries across messaging apps outside business hours or while technicians are on-site. Without structured intake, lead scoring, and payment tracking:
- Urgent enquiries go unanswered.
- Business owners cannot separate high-intent opportunities from casual price checks.
- Follow-ups and installment collections slip through the cracks.

---

## 03. Proposed Solution
LeadPulse AI provides:
1. **Telegram AI Sales Receptionist (Text + Voice-to-Lead):** Understands English, Hindi, and Hinglish text and voice notes, extracts structured details, and qualifies leads one question at a time.
2. **Explainable 100-Point Lead Scoring & Revenue Leakage Radar:** Combines Gemini extraction with deterministic backend scoring rules (`Hot >= 75`, `Warm 50-74`, `Cold 0-49`).
3. **3-Column Unified Inbox with Human Takeover:** Live Telegram sync, customer intelligence, and instant AI/Human switching.
4. **Deal Negotiation, Installments & Payment Verification:** Tracks quoted vs. negotiated deal values, discounts, immutable payments, automated D-4..D0 Telegram reminders (with UPI/Bank/QR & `"I've Paid"` button), screenshot proof upload to private Supabase Storage, atomic owner approval, and idempotent Final Thank-You messages.
5. **AI Business Daily Briefing & Lead Velocity Analytics:** Proactive owner Telegram briefing via secure one-time linking, plus response/qualification/conversion velocity metrics.

---

## 04. System Architecture & Diagrams

### System Architecture
```mermaid
flowchart LR
    C["Customer on Telegram (Text / Voice / Proof)"] --> TG["Telegram Bot API"]
    TG -->|HTTPS Webhook| WH["/api/telegram/webhook"]
    WH -->|Text| AE["Shared AI Agent Engine"]
    WH -->|Voice / Audio| VL["Voice-to-Lead (Gemini Audio)"]
    VL --> AE
    WH -->|Proof Image| ME["Media Validator + payment-evidence Bucket"]
    AE --> DB[(Supabase PostgreSQL + RLS)]
    ME --> DB
    O["Business Owner"] -->|Browser| NEXT["Next.js App Router Dashboard"]
    NEXT --> DB
    CRON["Vercel Cron (30 4 * * * UTC / 10:00 AM IST)"] --> REM["Payment Reminders & Daily Briefing"]
    REM --> TG
```

### Database ER Diagram
```mermaid
erDiagram
    BUSINESSES ||--o{ LEADS : owns
    BUSINESSES ||--o{ CONVERSATIONS : owns
    BUSINESSES ||--o| BUSINESS_PAYMENT_SETTINGS : configures
    BUSINESSES ||--o| OWNER_TELEGRAM_LINKS : links
    LEADS ||--o{ LEAD_ACTIVITIES : logs
    LEADS ||--o{ PAYMENTS : records
    LEADS ||--o{ PAYMENT_INSTALLMENTS : schedules
    LEADS ||--o{ PAYMENT_VERIFICATION_REQUESTS : submits
    PAYMENT_VERIFICATION_REQUESTS ||--o{ PAYMENT_VERIFICATION_EVIDENCE : attaches
    CONVERSATIONS ||--o{ CONVERSATION_MESSAGES : contains
```

### AI Agent & Telegram Conversation Workflow
```mermaid
flowchart TD
    IN["Inbound Telegram Update"] --> DEDUP{"Valid Secret & New update_id?"}
    DEDUP -->|No| STOP["401 / Ignore"]
    DEDUP -->|Yes| TYPE{"Update Type"}
    TYPE -->|Slash Command / Callback| CMD["Customer Commands (/mydeals, /pay, /balance, /status)"]
    TYPE -->|Voice / Audio| VOICE["Validate OGG/MP3/WAV/M4A -> Gemini Transcribe -> Discard Audio"]
    TYPE -->|Text| AGENT["handleAgentMessage()"]
    VOICE --> AGENT
    AGENT -->|Human Mode| PAUSE["Save Message & Pause AI"]
    AGENT -->|AI Mode| GEM["Gemini JSON + Deterministic 100-pt Score"]
```

### Voice-to-Lead Architecture
```mermaid
flowchart LR
    V["Telegram voice/audio (<=10MB, <=180s)"] --> GF["Telegram getFile + Server Download"]
    GF --> SIG["Magic-Byte Signature Check (OGG/MP3/WAV/M4A/WebM)"]
    SIG --> GEM["Gemini Inline Audio Transcription & Field Extraction"]
    GEM --> DEL["Discard Audio Buffer (No Long-Term Audio Retention)"]
    DEL --> INBOX["Store Transcript + Extracted Fields in Unified Inbox"]
```

### Payment Verification Workflow
```mermaid
flowchart TD
    P1["Customer runs /pay or clicks I've Paid"] --> P2["Select Deal & Installment -> View UPI/QR/Bank"]
    P2 --> P3["Enter Amount -> Method -> (UTR if non-UPI) -> Upload Screenshot"]
    P3 --> P4["Validate JPEG/PNG/WebP <=8MB -> Private Storage payment-evidence"]
    P4 --> P5["Save pending_verification + Audit Log"]
    P5 --> P6["Owner Reviews on /app/payments/verification"]
    P6 -->|Approve| P7["Atomic RPC approve_payment_verification_request()"]
    P7 --> P8["Telegram Confirmation + Final Thank-You if Balance=0"]
    P6 -->|Reject| P9["Require Reason + Notify Customer on Telegram"]
```

---

## 05. Technologies and Tools Used
- Next.js 16.5.1 (App Router), React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide React, React Hook Form, Zod.
- Google Gemini API (`@google/genai`, `gemini-3.5-flash-lite`), Official Telegram Bot API.
- Supabase PostgreSQL, Supabase Auth, Row Level Security (RLS), Private Supabase Storage.
- Vercel Production Hosting & Vercel Cron (`30 4 * * *` UTC).
- Vitest, ESLint, `tsc --noEmit`.

---

## 06. Implementation Methodology
- **Incremental Modular Extensions:** All features extend the shared Next.js + Supabase architecture without duplicating AI or scoring logic.
- **Channel-Agnostic Agent Engine:** `lib/agent/agent-engine.ts` powers Telegram today and is ready for a future WhatsApp Business API adapter.
- **Atomic Financial Integrity:** Concurrent approvals and duplicate UTRs are prevented at the database level via `approve_payment_verification_request` (`FOR UPDATE` row locking).

---

## 07. AI/ML Model Details
- **Model:** Google Gemini (`gemini-3.5-flash-lite` via `GEMINI_MODEL`).
- **Lead Scoring:** Combines Gemini contextual extraction with deterministic backend rules (Purchase Intent 30, Urgency 20, Budget Fit 20, Engagement 20, Completeness 10; `Hot >= 75`, `Warm 50-74`, `Cold 0-49`). This is an explainable heuristic rubric, not a statistical conversion prediction model.
- **Voice-to-Lead:** Processes OGG/MP3/WAV/M4A/WebM audio inline via Gemini and discards raw audio buffers immediately after extraction.

---

## 08. Dataset Information
- LeadPulse AI does **not** use a proprietary ML training dataset.
- Demonstration workspace (**CoolCare AC Services**) uses synthetic demonstration records (`is_demo = true`) for leads, payments, installments, and sample chat history.

---

## 09. API Integrations
- **Official Telegram Bot API:** `setWebhook`, `setMyCommands`, `getMe`, `getWebhookInfo`, `sendMessage`, `sendPhoto`, `answerCallbackQuery`, `getFile`.
- **Google Gemini API:** Structured JSON qualification, Voice-to-Lead transcription/extraction, follow-up/campaign drafting, and Daily Briefing recommendations.
- **Supabase:** Auth, PostgreSQL + RLS, RPC, and Private Storage (`payment-qr-codes`, `payment-evidence`).
- **WhatsApp:** Click-to-chat in Follow-ups; full WhatsApp Business API integration is **coming soon**.

---

## 10. Application Screenshots & Setup
- Live URL: https://leadpulse-ai-iota.vercel.app
- Telegram Bot: https://t.me/Lead_Pu_Lse_bot?start=demo
- Environment variables required (`.env.example`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`, `CRON_SECRET`, `NEXT_PUBLIC_APP_URL`.
- Migrations in `supabase/migrations/`: `202612130001` through `202612130006`.

---

## 11. Challenges Faced
- **Next.js 16 `cacheComponents`:** Conflicted with `dynamic = "force-dynamic"` on SSR auth routes; resolved in `next.config.ts`.
- **Telegram `BUTTON_DATA_INVALID`:** Inline `callback_data` has a 64-byte limit; resolved with compact `ip:<installment_id>` / `ipl:<lead_id>` tokens.
- **Telegram `allowed_updates`:** Initial webhook omitted `callback_query`; updated via `scripts/set-telegram-webhook.ts`.
- **Gemini Model Deprecation:** `gemini-2.5-flash` returned 404 for new keys; updated to `gemini-3.5-flash-lite`.

---

## 12. Future Enhancements & Known Limitations
- **WhatsApp Business Cloud API Adapter:** Planned future integration reusing `handleAgentMessage()`.
- **Automated Daily Schedule:** Vercel Cron runs once daily at `10:00 AM IST` (`30 4 * * *` UTC).
- **Manual UPI/Bank Verification:** Ordinary UPI/bank transfers require business-owner approval on `/app/payments/verification`; automated gateway settlement webhooks are future work.
