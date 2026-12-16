import { readFileSync, existsSync } from "fs";
import { resolve } from "path";

function loadEnvLocal() {
  const envPath = resolve(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return;
  const content = readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function main() {
  loadEnvLocal();

  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "");
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();

  if (!token || !token.includes(":")) {
    console.error("Error: TELEGRAM_BOT_TOKEN is missing or invalid in environment.");
    process.exit(1);
  }

  if (!appUrl || !appUrl.startsWith("https://")) {
    console.error(
      "Error: NEXT_PUBLIC_APP_URL must be an HTTPS URL for Telegram webhooks (got:",
      appUrl || "empty",
      ")"
    );
    process.exit(1);
  }

  const webhookUrl = `${appUrl}/api/telegram/webhook`;
  console.log("Registering Telegram webhook:", webhookUrl);

  const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: webhookUrl,
      secret_token: secret,
      allowed_updates: ["message", "callback_query"],
    }),
  });

  const data = await res.json();
  console.log("Telegram setWebhook response:", JSON.stringify(data, null, 2));

  if (!data.ok) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
