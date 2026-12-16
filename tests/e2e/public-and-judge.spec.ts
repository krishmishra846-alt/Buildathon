import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";

const EVIDENCE_DIR = path.join(process.cwd(), "docs", "QA", "evidence");

function ensureEvidenceDir() {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
}

test.describe("Public Website, Judge Demo & Accessibility QA", () => {
  test.beforeAll(() => {
    ensureEvidenceDir();
  });

  const publicRoutes = [
    { path: "/", name: "landing" },
    { path: "/demo", name: "demo" },
    { path: "/judge-demo", name: "judge-demo" },
    { path: "/login", name: "login" },
    { path: "/signup", name: "signup" },
    { path: "/forgot-password", name: "forgot-password" },
  ];

  for (const route of publicRoutes) {
    test(`renders ${route.path} cleanly with no console/network errors or horizontal overflow`, async ({
      page,
    }, testInfo) => {
      const consoleErrors: string[] = [];
      const failedRequests: string[] = [];

      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });
      page.on("requestfailed", (req) => {
        failedRequests.push(`${req.method()} ${req.url()}: ${req.failure()?.errorText}`);
      });

      const res = await page.goto(route.path, { waitUntil: "networkidle" });
      expect(res?.status()).toBe(200);

      const overflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > window.innerWidth + 2;
      });
      expect(overflow).toBe(false);

      await page.screenshot({
        path: path.join(EVIDENCE_DIR, `${route.name}-${testInfo.project.name}.png`),
        fullPage: false,
      });

      // Accessibility scan (critical/serious violations)
      const axeResults = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze();
      const criticalViolations = axeResults.violations.filter(
        (v) => v.impact === "critical"
      );
      expect(criticalViolations, JSON.stringify(criticalViolations, null, 2)).toEqual([]);

      expect(consoleErrors).toEqual([]);
      expect(failedRequests).toEqual([]);
    });
  }

  test("Landing page Telegram CTA points to @Lead_Pu_Lse_bot?start=demo", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const tgLink = page.locator('a[href*="t.me/Lead_Pu_Lse_bot?start=demo"]').first();
    await expect(tgLink).toBeVisible();
    const href = await tgLink.getAttribute("href");
    expect(href).toBe("https://t.me/Lead_Pu_Lse_bot?start=demo");
  });

  test("Judge Demo page navigates to /login?mode=judge with prefilled email and empty password", async ({
    page,
  }) => {
    await page.goto("/judge-demo", { waitUntil: "networkidle" });
    await expect(page.getByText("Welcome to LeadPulse AI — Hackathon Judge Access")).toBeVisible();
    await expect(page.getByText("whiteghostinj@gmail.com")).toBeVisible();
    await expect(page.getByText(/Ac wala/)).toBeVisible();

    const tgLink = page.locator('a[href="https://t.me/Lead_Pu_Lse_bot?start=demo"]');
    await expect(tgLink).toBeVisible();

    await page.getByRole("link", { name: /Continue to Judge Login/i }).click();
    await page.waitForURL("**/login?mode=judge");

    const emailInput = page.locator('input[type="email"]');
    const passwordInput = page.locator('input[type="password"]');
    await expect(emailInput).toHaveValue("whiteghostinj@gmail.com");
    await expect(emailInput).toHaveAttribute("autocomplete", "username");
    await expect(passwordInput).toHaveValue("");
    await expect(passwordInput).toHaveAttribute("autocomplete", "current-password");
    await expect(page.getByText("Judge Demo Login Credentials")).toBeVisible();
    await expect(page.getByRole("button", { name: /Copy Email/i })).toBeVisible();
    // Normal login page must NOT display the Judge Demo Credentials card
    await page.goto("/login", { waitUntil: "networkidle" });
    await expect(page.getByText("Judge Demo Login Credentials")).toHaveCount(0);
  });

  test("Unauthenticated visitor is redirected from /app/dashboard to /login", async ({ page }) => {
    await page.goto("/app/dashboard", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/login/);
  });
});
