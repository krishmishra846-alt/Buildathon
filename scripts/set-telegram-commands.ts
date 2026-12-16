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

const TELEGRAM_COMMANDS = [
  { command: "start", description: "Start LeadPulse AI assistant and connect your account." },
  { command: "help", description: "View all available commands." },
  { command: "businesses", description: "List and switch between your connected businesses." },
  { command: "switch", description: "Switch active business context." },
  { command: "currentbusiness", description: "Show currently selected business." },
  { command: "mydeals", description: "View your business deals." },
  { command: "payments", description: "View your payment history." },
  { command: "balance", description: "View outstanding balances." },
  { command: "pay", description: "Make a payment and submit payment proof." },
  { command: "status", description: "Check submitted payment verification status." },
  { command: "receipt", description: "View verified payment summary." },
  { command: "support", description: "Request help from the business." },
  { command: "notifications", description: "Manage payment notification preferences." },
  { command: "cancel", description: "Cancel the current operation." },
];

async function main() {
  loadEnvLocal();
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token || !token.includes(":")) {
    console.error("Error: TELEGRAM_BOT_TOKEN is missing or invalid.");
    process.exit(1);
  }

  const res = await fetch(`https://api.telegram.org/bot${token}/setMyCommands`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ commands: TELEGRAM_COMMANDS }),
  });

  const data = await res.json();
  console.log("setMyCommands response:", JSON.stringify(data, null, 2));
  if (!data.ok) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
