# LeadPulse AI — Judge Demo & Multi-Tenant Setup Guide

## Overview
LeadPulse AI runs two simultaneous experiences on the same production deployment (`https://leadpulse-ai-iota.vercel.app`):

1. **Permanent Hackathon Judge Demo Workspace (`Ac wala`)** — pre-populated synthetic workspace owned by `whiteghostinj@gmail.com`.
2. **Open Public Multi-Tenant Registration** — any visitor can register at `/signup` using their own Gmail/email, complete `/onboarding`, and operate an isolated business workspace.

---

## 1. Judge Demo Account Provisioning
Provisioning is handled idempotently by `scripts/seed-judge-demo.ts`:

```bash
npm run seed:judge-demo
```

What the script does:
- Checks Supabase Auth for `whiteghostinj@gmail.com`.
  - If present, it reuses the existing user ID without overwriting the password or resetting verification.
  - If absent, it provisions the account via `supabase.auth.admin.inviteUserByEmail(...)` so the owner can establish a dedicated LeadPulse password without storing any hardcoded password in code or docs.
- Creates or reuses the `Ac wala` business workspace (`is_demo = true`, `is_system_managed = true`, `entry_token = "demo"`, `currency = "INR"`, `Asia/Kolkata`).
- Seeds **14 synthetic leads** (scored via `calculateLeadScore()`), **5 read-only sample inbox conversations**, follow-ups, installments, cash + UPI payment examples, and a sample payment verification request with an image labelled `SAMPLE — NOT A REAL PAYMENT RECEIPT`.

---

## 2. Accessing the Judge Demo Workspace
1. Open **`https://leadpulse-ai-iota.vercel.app/judge-demo`**.
2. Click **Continue to Judge Login** (navigates to `/login?mode=judge` with `whiteghostinj@gmail.com` prefilled and the password field empty).
3. Sign in with the established LeadPulse password for `whiteghostinj@gmail.com`.
   - If the password has not been set yet or needs recovery, use **Forgot Password?** (`/forgot-password`) to receive a password setup/reset link via `/auth/callback?next=/reset-password`.
4. After login, `/app/dashboard` displays the **Hackathon Judge Demo Workspace — Ac wala** banner.

---

## 3. Restoring the Judge Demo Dataset
Inside **Settings → Restore Judge Demo Workspace**, the judge can reset the synthetic dataset back to its initial state:
- Only records tagged with `demo_seed_id` (or `demo_chat_%` conversations) inside `Ac wala` are deleted and re-seeded.
- The `whiteghostinj@gmail.com` Auth user, `Ac wala` business settings, live Telegram customer enquiries, and all other users' workspaces are preserved.
- No Telegram reminders or customer notifications are sent during restoration.

---

## 4. Normal Public Signup & Multi-Tenant Isolation
- Any visitor can open **`/signup`**, register with their own email address, and complete **`/onboarding`** to create their own isolated business workspace.
- New users are never attached to `Ac wala` and cannot read or modify `Ac wala` leads, conversations, payments, or storage files (enforced by Supabase Auth and PostgreSQL Row Level Security).
- Newly onboarded users can optionally click **Load Sample Business Workspace** to seed synthetic data inside their own isolated workspace (`entry_token: biz_<id>`), separate from `Ac wala`.

---

## 5. Trying the AI Agent on Telegram
- Public demo link: **`https://t.me/Lead_Pu_Lse_bot?start=demo`**
- The reserved `start=demo` payload resolves strictly to the `Ac wala` Judge Demo workspace.
- No website signup is required for a customer to test text or voice enquiries on Telegram.
- Multi-business routing (`/businesses`, `/switch`, `/currentbusiness`) keeps customer sessions isolated across independent businesses.

---

## 6. Synthetic vs. Live Records
- Seeded demo leads are labelled `(Sample)` / `[Synthetic Demo]` and tracked via `demo_seed_id`.
- Seeded sample Inbox conversations (`demo_chat_*`) are read-only so the app never sends real Telegram messages to simulated chat IDs.
- Seeded payment verification evidence is a generated placeholder graphic (`SAMPLE — NOT A REAL PAYMENT RECEIPT.png`).
