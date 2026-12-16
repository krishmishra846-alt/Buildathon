import { expect, test } from "@playwright/test";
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
const EVIDENCE_DIR = path.join(process.cwd(), "docs", "QA", "evidence");

test.describe("Authenticated Multi-Tenant Workspace & Financial QA", () => {
  const qaEmail = `qa-fixture-${Date.now()}@example.com`;
  const qaPassword = `QaPass!${Date.now()}Aa`;
  let qaUserId = "";
  let qaBusinessId = "";
  let qaLeadId = "";
  let acWalaLeadId = "";

  test.beforeAll(async () => {
    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
    const admin = createClient(
      env.NEXT_PUBLIC_SUPABASE_URL!,
      env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );

    // 1. Create isolated QA test user (never touches whiteghostinj@gmail.com or Ac wala)
    const { data: userRes, error: uErr } = await admin.auth.admin.createUser({
      email: qaEmail,
      password: qaPassword,
      email_confirm: true,
    });
    if (uErr || !userRes.user) {
      throw new Error(`Failed creating QA fixture user: ${uErr?.message}`);
    }
    qaUserId = userRes.user.id;

    // 2. Create isolated QA test business
    const { data: bizRes, error: bErr } = await admin
      .from("businesses")
      .insert({
        owner_id: qaUserId,
        name: "QA Isolated HVAC",
        industry: "AC Repair & HVAC Installation",
        services: ["Split AC Installation", "AC Gas Refill"],
        location: "Pune",
        currency: "INR",
        entry_token: `qa_${qaUserId.slice(0, 10)}`,
        is_demo: false,
        is_system_managed: false,
      })
      .select("id")
      .single();
    if (bErr || !bizRes) {
      throw new Error(`Failed creating QA fixture business: ${bErr?.message}`);
    }
    qaBusinessId = bizRes.id;

    // 3. Create synthetic financial reconciliation fixture inside QA business:
    // Deal ₹24,000, Quoted ₹25,000 (Discount ₹1,000), Cash ₹5,000 + UPI ₹5,000 = ₹10,000 collected (41.67%)
    const { data: leadRes, error: lErr } = await admin
      .from("leads")
      .insert({
        business_id: qaBusinessId,
        full_name: "QA Financial Fixture",
        phone: "+91 90000 00001",
        source: "manual",
        service_interest: "Split AC Installation",
        status: "Converted",
        estimated_value: 30000,
        initial_estimated_value: 30000,
        quoted_amount: 25000,
        final_deal_value: 24000,
        discount_amount: 1000,
        payment_status: "partially_paid",
        lead_score: 85,
        score_band: "Hot",
      })
      .select("id")
      .single();
    if (lErr || !leadRes) {
      throw new Error(`Failed creating QA fixture lead: ${lErr?.message}`);
    }
    qaLeadId = leadRes.id;

    await admin.from("payments").insert([
      {
        business_id: qaBusinessId,
        lead_id: qaLeadId,
        amount: 5000,
        payment_method: "Cash",
        status: "paid",
        created_by: qaUserId,
        notes: "QA Cash payment",
      },
      {
        business_id: qaBusinessId,
        lead_id: qaLeadId,
        amount: 5000,
        payment_method: "UPI",
        transaction_reference: `QA-UTR-${Date.now()}`,
        status: "paid",
        created_by: qaUserId,
        notes: "QA UPI payment",
      },
    ]);

    // 4. Find one Ac wala lead ID to verify IDOR protection
    const { data: acLead } = await admin
      .from("leads")
      .select("id")
      .eq("demo_seed_id", "judge_lead_whiteghost")
      .limit(1)
      .maybeSingle();
    acWalaLeadId = acLead?.id ?? "";
  });

  test.afterAll(async () => {
    if (!qaUserId) return;
    const admin = createClient(
      env.NEXT_PUBLIC_SUPABASE_URL!,
      env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
    if (qaBusinessId) {
      await admin.from("businesses").delete().eq("id", qaBusinessId);
    }
    await admin.auth.admin.deleteUser(qaUserId);
  });

  test("logs in via /login, verifies dashboard & financial reconciliation, navigates all app pages, and blocks cross-tenant IDOR", async ({
    page,
  }, testInfo) => {
    test.setTimeout(90_000);
    test.skip(testInfo.project.name !== "chromium-desktop", "Run full authenticated flow once on desktop");

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.goto("/login", { waitUntil: "networkidle" });
    await page.locator('input[type="email"]').fill(qaEmail);
    await page.locator('input[type="password"]').fill(qaPassword);
    await page.getByRole("button", { name: /^Sign In$/i }).click();

    await page.waitForURL("**/app/dashboard", { timeout: 20_000 });
    await expect(page.getByText("QA Isolated HVAC").first()).toBeVisible();
    // Should NEVER show Judge Demo banner for normal user
    await expect(page.getByText(/Hackathon Judge Demo Workspace/i)).toHaveCount(0);

    // Financial reconciliation assertions: ₹24,000 confirmed, ₹10,000 collected, ₹14,000 outstanding
    await expect(page.getByText("₹24,000").first()).toBeVisible();
    await expect(page.getByText("₹10,000").first()).toBeVisible();
    await expect(page.getByText("₹14,000").first()).toBeVisible();

    await page.screenshot({
      path: path.join(EVIDENCE_DIR, "qa-dashboard-desktop.png"),
      fullPage: false,
    });

    // Navigate through all authenticated app sections
    const appRoutes = [
      "/app/leads",
      `/app/leads/${qaLeadId}`,
      "/app/inbox",
      "/app/follow-ups",
      "/app/analytics",
      "/app/campaign-studio",
      "/app/integrations",
      "/app/payments/verification",
      "/app/settings",
    ];
    for (const r of appRoutes) {
      const resp = await page.goto(r, { waitUntil: "domcontentloaded" });
      expect(resp?.status(), `Route ${r} returned ${resp?.status()}`).toBe(200);
    }

    expect(consoleErrors).toEqual([]);

    // Cross-tenant IDOR check: QA user must be denied Ac wala's lead & payments mutations (returns 404)
    if (acWalaLeadId) {
      const idorResults = await page.evaluate(async (targetId) => {
        const payRes = await fetch(`/api/leads/${targetId}/payments`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amount: 100, payment_method: "Cash" }),
        });
        const patchRes = await fetch(`/api/leads/${targetId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notes: "idor-probe" }),
        });
        return { payStatus: payRes.status, patchStatus: patchRes.status };
      }, acWalaLeadId);
      expect([403, 404]).toContain(idorResults.payStatus);
      expect([403, 404]).toContain(idorResults.patchStatus);
    }
  });
});
