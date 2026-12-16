# LeadPulse AI — Known Limitations

1. **WhatsApp Business API:** Automated WhatsApp Business Cloud API messaging is **not** implemented yet; Follow-ups provide WhatsApp click-to-chat (`wa.me`) message-preparation links only (clearly labelled in `/app/integrations`).
2. **Payment Gateway Auto-Settlement:** Ordinary UPI and bank transfers require business-owner review and approval in `/app/payments/verification` before counting toward `Amount Collected`.
3. **Explainable Heuristic Lead Scoring:** The 100-point score (`lib/ai/scoring.ts`) is an LLM-assisted explainable heuristic, not a statistically calibrated ML conversion-probability model trained on large outcome datasets.
4. **Vercel Cron Schedule:** Automated payment reminders and owner briefings run once daily at `04:30 UTC` (`10:00 AM IST`) on Vercel Hobby Cron.
5. **Dev-Dependency Advisories:** `npm audit` reports 3 advisories strictly in dev-time test runner packages (`vitest`, `@vitest/mocker`, `tinypool`) and **0** production runtime vulnerabilities.
6. **External Telegram Client Automation:** Live native Telegram app interactions (voice recording and in-app screenshot upload) cannot be driven by headless Playwright and require manual device testing.
