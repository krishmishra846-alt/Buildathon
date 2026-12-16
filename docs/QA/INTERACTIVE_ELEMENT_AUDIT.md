# LeadPulse AI — Interactive Element Audit

All interactive controls across public and authenticated routes were inventoried and verified against live DOM renders (`docs/QA/evidence/judge-tour/`), Playwright E2E specs, and API route handlers.

| Control Group | Route(s) | Controls Verified | Accessible Name | Status | Notes |
|---|---|---|---|---|---|
| Public Navbar & Hero CTAs | `/`, `/demo`, `/judge-demo` | Logo, Features, How it works, Pricing, Live Demo, Judge Demo, Login, Get Started, Start Free, Try AI Agent on Telegram | Yes | **PASSED** | Telegram CTA verified as `https://t.me/Lead_Pu_Lse_bot?start=demo` |
| Judge Demo Credentials Card | `/judge-demo`, `/login?mode=judge` | Copy Email, Copy Password, Copy Both, Login to Judge Demo, Continue to Judge Login, Create Your Own Account | Yes | **PASSED** | Clipboard fallback toast verified; direct Supabase Auth login redirects to `/app/dashboard` |
| Dual-Mode Auth Forms | `/login`, `/signup`, `/forgot-password`, `/reset-password` | Option 1 Judge Switch, Option 2 Own Account Switch, Show/Hide Password, Submit, Forgot Password, Signup, Recovery Submit | Yes | **PASSED** | `autocomplete="username"` & `current-password` verified; normal `/login` hides Judge credentials |
| Sidebar & Top Bar | `/app/*` | 9 Sidebar links, Sign out, Mobile menu toggle, Global search, Notification bell | Yes | **PASSED** | All 9 routes return HTTP `200` with `0` console errors |
| Dashboard Controls | `/app/dashboard` | Settings & Restore Demo, Open Unified Inbox, Convert Lead modal | Yes | **PASSED** | Live polling `/api/dashboard/metrics` verified |
| Leads Pipeline & Detail | `/app/leads`, `/app/leads/[id]` | Search, Stage/Priority/Sort filters, Table/Kanban toggle, Import CSV, Add Lead, View, Delete, Recalculate Score, Generate Follow-up, Record Payment, Installment Plan, Edit Deal, Correct Method, Send Reminder, Mark Fully Paid | Yes | **PASSED** | Kanban toggle & Lead Detail navigation verified in live Judge tour |
| Unified Inbox & Voice | `/app/inbox` | Search chats, Sync Now, Conversation select, AI/Human Takeover toggle, Send Reply (guarded on `demo_chat_*`), Voice Play/Pause & Retry | Yes | **PASSED** | Read-only guard on `demo_chat_*` sample threads verified |
| Follow-ups | `/app/follow-ups` | Overdue / Due Today / Upcoming / Completed tabs, Search, Schedule, Copy, Mark Contacted, WhatsApp Click-to-Chat | Yes | **PASSED** | WhatsApp accurately opens `wa.me` preparation link |
| Payment Verification Queue | `/app/payments/verification` | Pending / Approved / Rejected tabs, Refresh, Evidence preview, APPROVE PAYMENT, REJECT PAYMENT | Yes | **PASSED** | Atomic `approve_payment_verification_request` RPC tested |
| Campaign Studio, Integrations & Settings | `/app/campaign-studio`, `/app/integrations`, `/app/settings` | Generate & Save Draft, Copy/Rotate Deep Link, Save Business Profile, Save Payment/QR, Owner Briefing Link, Restore Judge Demo Workspace | Yes | **PASSED** | `Restore Judge Demo Workspace` strictly gated to `is_demo && is_system_managed` |
