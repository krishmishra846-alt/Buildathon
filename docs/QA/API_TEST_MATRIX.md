# LeadPulse AI — API Test Matrix

| API Route | Methods | Auth Guard | Business Ownership / Isolation | Key Validation & Error Handling | Security Notes |
|---|---|---|---|---|---|
| `/api/business/onboarding` | `POST` | Supabase session | Creates business owned by `user.id` | Zod `onboardingSchema`; generates unique `biz_*` `entry_token` | Never attaches new user to `Ac wala` |
| `/api/business/settings` | `PATCH` | `getAuthenticatedBusiness()` | `.eq("id", business.id)` | Validates business profile fields | Protected by session + RLS |
| `/api/business/payment-settings` | `GET`, `PUT` | `getAuthenticatedBusiness()` | Scoped to `business.id` | Validates UPI/Bank/Notification preferences | Banking details never exposed publicly |
| `/api/business/payment-settings/qr` | `POST` | `getAuthenticatedBusiness()` | Stores in `payment-qr-codes/${business.id}/...` | Validates image MIME & size | Private bucket + short-lived signed URLs |
| `/api/business/owner-telegram` | `GET`, `POST`, `DELETE` | `getAuthenticatedBusiness()` | Scoped to `business.id` | One-time verification token for owner linking | Customer linking cannot grant owner access |
| `/api/business/owner-telegram/briefing` | `POST` | `getAuthenticatedBusiness()` | Scoped to `business.id` | Triggers owner briefing preview via verified `owner_telegram_links` | Fails safely if owner Telegram not linked |
| `/api/business/telegram-link/rotate` | `POST` | `getAuthenticatedBusiness()` | Scoped to `business.id` | Generates new opaque `entry_token` | Preserves `is_system_managed` demo safety |
| `/api/dashboard/metrics` | `GET` | `getAuthenticatedBusiness()` | Scoped to `business.id` | Computes live KPIs from Supabase | Zero hardcoded KPIs |
| `/api/demo/load` | `POST` | Supabase session | Creates/uses requesting user's own business | Uses `biz_${user.id.slice(0, 12)}` | Never touches `Ac wala` |
| `/api/demo/reset` | `POST` | `getAuthenticatedBusiness()` | Requires `business.is_demo === true` | Returns 403 on real businesses | Never deletes other businesses |
| `/api/demo/restore-judge` | `POST` | `getAuthenticatedBusiness()` | Requires `business.is_demo && business.is_system_managed` | Deletes/re-seeds only `demo_seed_id` rows | Preserves Judge Auth & live Telegram leads |
| `/api/leads` | `GET`, `POST` | `getAuthenticatedBusiness()` | Scoped to `business.id` | Zod validation, `calculateLeadScore()` | RLS + business check |
| `/api/leads/import` | `POST` | `getAuthenticatedBusiness()` | Scoped to `business.id` | Validates CSV rows, rejects negative/invalid values | Business-scoped insert |
| `/api/leads/[id]` | `GET`, `PATCH`, `DELETE` | `getAuthenticatedBusiness()` | `.eq("id", id).eq("business_id", business.id)` | Returns 404 for cross-business ID | IDOR protected |
| `/api/leads/[id]/deal` | `POST`, `PATCH` | `getAuthenticatedBusiness()` | `.eq("business_id", business.id)` | Validates deal amount, discount, owner-confirmed conversion | Audit logged |
| `/api/leads/[id]/payments` | `GET`, `POST` | `getAuthenticatedBusiness()` | `.eq("business_id", business.id)` | Prevents overpayment / duplicate UTR | Marks manual cash as owner-verified |
| `/api/leads/[id]/payments/[paymentId]/correct-method` | `POST` | `getAuthenticatedBusiness()` | `.eq("business_id", business.id)` | Requires reason & owner confirmation; preserves amount | Immutable `payment_audit_logs` |
| `/api/leads/[id]/installments` | `POST`, `PATCH` | `getAuthenticatedBusiness()` | `.eq("business_id", business.id)` | Schedule sum must equal `final_deal_value` | Prevents double counting |
| `/api/leads/[id]/payment-reminder` | `POST` | `getAuthenticatedBusiness()` | `.eq("business_id", business.id)` | Cooldown & confirmation guard | Logs in `payment_reminder_logs` |
| `/api/leads/[id]/verifications/[reqId]` | `POST` | `getAuthenticatedBusiness()` | `.eq("business_id", business.id)` | Atomic `approve_payment_verification_request` RPC; rejection requires reason | Prevents double approval / duplicate UTR |
| `/api/payments/verifications` | `GET` | `getAuthenticatedBusiness()` | `.eq("business_id", business.id)` | Generates short-lived signed URLs for evidence | Private `payment-evidence` bucket |
| `/api/inbox` | `GET` | `getAuthenticatedBusiness()` | `.eq("business_id", business.id)` | Returns business conversations & messages | Business-isolated |
| `/api/inbox/[id]/mode` | `POST` | `getAuthenticatedBusiness()` | `.eq("business_id", business.id)` | Toggles `ai` / `human` per conversation | Isolated per business conversation |
| `/api/inbox/[id]/reply` | `POST` | `getAuthenticatedBusiness()` | `.eq("business_id", business.id)` | Rejects `demo_chat_*` read-only threads | Sends via Telegram Bot API |
| `/api/inbox/media` | `GET`, `POST` | `getAuthenticatedBusiness()` | `.eq("business_id", business.id)` + path prefix check | Signed URL (300s) for `conversation-media`; retry transcription | Private bucket, no bot token exposure |
| `/api/follow-ups` | `GET`, `POST`, `PATCH` | `getAuthenticatedBusiness()` | `.eq("business_id", business.id)` | `Asia/Kolkata` date classification | Updates `last_contacted_at` |
| `/api/campaigns` | `GET`, `POST` | `getAuthenticatedBusiness()` | `.eq("business_id", business.id)` | Gemini copy + fallback | Business-scoped |
| `/api/integrations/telegram/status` | `GET` | `getAuthenticatedBusiness()` | Scoped to `business.id` | Checks `getMe` / `getWebhookInfo` server-side | Never returns `TELEGRAM_BOT_TOKEN` |
| `/api/telegram/webhook` | `POST` | `X-Telegram-Bot-Api-Secret-Token` | Resolves `startToken` / `telegram_chat_context` server-side | Deduplicates `update_id`; handles text, voice, screenshots, commands | Never trusts client-supplied `business_id` |
| `/api/cron/payment-reminders` | `GET`, `POST` | `Bearer CRON_SECRET` | Iterates active businesses with enabled reminders | Idempotent `payment_reminder_logs` & `daily_briefing_logs` | Returns 401 when unauthorized |
