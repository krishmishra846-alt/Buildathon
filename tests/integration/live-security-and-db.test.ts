import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";

function loadEnvLocal(): Record<string, string> {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return {};
  return Object.fromEntries(
    fs
      .readFileSync(envPath, "utf8")
      .split(/\r?\n/)
      .filter((l) => l && !l.startsWith("#") && l.includes("="))
      .map((l) => {
        const idx = l.indexOf("=");
        return [l.slice(0, idx).trim(), l.slice(idx + 1).trim()];
      })
  );
}

const env = { ...loadEnvLocal(), ...process.env };
const BASE_URL = env.PLAYWRIGHT_BASE_URL || "https://leadpulse-ai-iota.vercel.app";

describe("Live Supabase RLS, Storage Privacy, API Auth & Judge Demo Reconciliation", () => {
  const admin = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL!,
    env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  const anon = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL!,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  it("blocks anonymous reads across all sensitive tables via RLS", async () => {
    const tables = [
      "businesses",
      "leads",
      "payments",
      "payment_installments",
      "payment_verification_requests",
      "conversations",
      "conversation_messages",
      "business_payment_settings",
    ];
    await Promise.all(
      tables.map(async (table) => {
        const { data } = await anon.from(table).select("id").limit(5);
        expect(data ?? [], `Anonymous read on ${table} should return 0 rows`).toEqual([]);
      })
    );
  }, 15_000);

  it("keeps payment-qr-codes, payment-evidence, and conversation-media buckets private", async () => {
    const { data: buckets, error } = await admin.storage.listBuckets();
    expect(error).toBeNull();
    for (const id of ["payment-qr-codes", "payment-evidence", "conversation-media"]) {
      const b = buckets?.find((x) => x.id === id);
      expect(b, `Bucket ${id} must exist`).toBeDefined();
      expect(b?.public, `Bucket ${id} must be private`).toBe(false);
    }
  });

  it("verifies Ac wala Judge Demo workspace seeded records and financial totals", async () => {
    const { data: biz } = await admin
      .from("businesses")
      .select("*")
      .eq("is_demo", true)
      .eq("is_system_managed", true)
      .eq("entry_token", "demo")
      .single();

    expect(biz).toBeDefined();
    expect(biz.name).toBe("Ac wala");

    const { count: leadCount } = await admin
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("business_id", biz.id)
      .not("demo_seed_id", "is", null);
    expect(leadCount).toBe(14);

    const { count: convCount } = await admin
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("business_id", biz.id)
      .not("demo_seed_id", "is", null);
    expect(convCount).toBe(5);

    const { data: wg } = await admin
      .from("leads")
      .select("id, final_deal_value, quoted_amount, discount_amount, status, payment_status")
      .eq("business_id", biz.id)
      .eq("demo_seed_id", "judge_lead_whiteghost")
      .single();
    expect(wg).toBeDefined();
    expect(Number(wg!.final_deal_value)).toBe(24000);
    expect(wg!.status).toBe("Converted");
    expect(wg!.payment_status).toBe("partially_paid");

    const { data: wgPayments } = await admin
      .from("payments")
      .select("amount, payment_method, status")
      .eq("lead_id", wg!.id);
    const totalWgCollected = (wgPayments ?? []).reduce((s, p) => s + Number(p.amount), 0);
    expect(totalWgCollected).toBe(10000);
  });

  it("rejects unauthorized production API calls cleanly", async () => {
    const endpoints = [
      { method: "GET", url: `${BASE_URL}/api/dashboard/metrics` },
      { method: "GET", url: `${BASE_URL}/api/leads` },
      { method: "GET", url: `${BASE_URL}/api/inbox/media?messageId=00000000-0000-0000-0000-000000000000` },
      { method: "POST", url: `${BASE_URL}/api/demo/restore-judge` },
      { method: "GET", url: `${BASE_URL}/api/cron/payment-reminders` },
    ];

    await Promise.all([
      ...endpoints.map(async (ep) => {
        const res = await fetch(ep.url, { method: ep.method });
        expect(res.status, `${ep.method} ${ep.url} should be 401`).toBe(401);
      }),
      (async () => {
        const whRes = await fetch(`${BASE_URL}/api/telegram/webhook`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Telegram-Bot-Api-Secret-Token": "invalid-secret-token",
          },
          body: JSON.stringify({ update_id: 1 }),
        });
        expect([401, 403]).toContain(whRes.status);
      })(),
    ]);
  }, 15_000);
});
