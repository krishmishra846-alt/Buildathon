# LeadPulse AI — QA Bug Report

## Summary
During the master QA and release-gate audit against `https://leadpulse-ai-iota.vercel.app`, all discovered P0/P1 defects were fixed and verified across three consecutive regression runs. Remaining low/medium items and dev-dependency advisories are documented below.

---

## Fixed Defects

### BUG-001 (P1 — High) — Judge Demo Seed Script Used Wrong Column Name (`score` vs `lead_score`)
- **Component:** `lib/judge-demo.ts` (`seedAcWalaJudgeDataset`)
- **Symptom:** Running `npm run seed:judge-demo` failed on the first lead insert with `Could not find the 'score' column of 'leads' in the schema cache`.
- **Root Cause:** The `leads` table schema defines `lead_score integer not null default 0`, not `score`, and `calculateLeadScore()` returns `{ lead_score, score_band, score_breakdown }`.
- **Fix:** Updated `lib/judge-demo.ts` to use `lead_score`, `score_band`, `score_breakdown`, and the exact `ScoringInput` properties.
- **Verification:** Re-ran `npm run seed:judge-demo` against live Supabase (`cblkclyxhgzwdrsunapu`) — seeded 14 synthetic leads, 5 sample conversations, and 5 synthetic payments for `Ac wala` (`6b58813f-b23d-4630-8743-81bf3d680c3e`), plus verified idempotency and totals in `tests/integration/live-security-and-db.test.ts`.

### BUG-002 (P1 — High) — Voice Note `fetch failed` Forwarded Raw Network Error & Missing Private Media Storage
- **Component:** `lib/telegram/client.ts`, `lib/telegram/voice.ts`, `app/api/telegram/webhook/route.ts`, `app/api/inbox/media/route.ts`
- **Symptom:** Production Telegram voice notes previously replied with raw `"fetch failed"` and were not persisted for Unified Inbox playback.
- **Fix:** Added bounded retries/timeouts (`fetchWithRetry`), token-sanitized staged error logging, private `conversation-media` storage upload (`202612130009_conversation_media.sql`), authorized signed-URL playback + transcription retry (`/api/inbox/media`), and `VoiceMessagePlayer` in Unified Inbox.
- **Verification:** Covered by `tests/voice-pipeline.test.ts` (7/7 tests passing) and live production auth guard check (`401 Unauthorized` when unauthenticated).

### BUG-003 (P2 — Medium) — Vitest CLI Filter in `package.json` Failed on Windows
- **Component:** `package.json` (`"test": "vitest run tests/*.test.ts"`)
- **Symptom:** Running `npm test` exited with code 1 (`No test files found`) because `vitest.config.ts` already handles discovery/excludes.
- **Fix:** Updated `"test"` to `"vitest run"` in `package.json` while excluding `tests/e2e/**` in `vitest.config.ts`.
- **Verification:** All 12 Vitest test files (52/52 tests) execute and pass cleanly.

---

## Remaining Known Issues / Advisories

### ADV-001 (P3 — Low / Dev-Dependency Only) — `npm audit` Advisories in `vitest` / `tinypool` / `@vitest/mocker`
- **Details:** `npm audit` reports 3 vulnerabilities (1 moderate, 2 critical) strictly in dev-time test runner packages (`vitest`, `@vitest/mocker`, `tinypool`). Zero production runtime dependencies reported vulnerabilities.
- **Impact:** Does not ship in Vercel production bundles.

### ADV-002 (P3 — Low / Manual Verification Required)
- **Details:** Live Telegram mobile/desktop client interactions (`https://t.me/Lead_Pu_Lse_bot?start=demo` button click inside Telegram app and Judge Demo password entry for `whiteghostinj@gmail.com`) require manual interaction by the account holder, as browser automation does not control the external Telegram native client or know the judge's private password.
