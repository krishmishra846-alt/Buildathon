import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  ensureAcWalaJudgeBusiness,
  ensureJudgeAuthUser,
  restoreJudgeDemoWorkspace,
  seedAcWalaJudgeDataset,
} from "@/lib/judge-demo";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const idx = line.indexOf("=");
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

async function main() {
  loadEnvLocal();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  }

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const authInfo = await ensureJudgeAuthUser(admin);

  const syncPassword = process.argv.includes("--sync-public-password");
  let passwordSynced = false;
  if (syncPassword) {
    const publicPass = process.env.JUDGE_DEMO_PUBLIC_PASSWORD?.trim();
    if (!publicPass || publicPass.length < 8) {
      throw new Error(
        "JUDGE_DEMO_PUBLIC_PASSWORD must be set (at least 8 characters) when using --sync-public-password."
      );
    }
    const { error: pwErr } = await admin.auth.admin.updateUserById(authInfo.userId, {
      password: publicPass,
      email_confirm: true,
    });
    if (pwErr) {
      throw new Error(`Failed updating Judge Demo password: ${pwErr.message}`);
    }
    passwordSynced = true;
  }

  const { business, created: bizCreated } = await ensureAcWalaJudgeBusiness(
    admin,
    authInfo.userId
  );
  const restoreMode = process.argv.includes("--restore");
  const seedInfo = restoreMode
    ? await restoreJudgeDemoWorkspace(admin, business.id, authInfo.userId)
    : await seedAcWalaJudgeDataset(admin, business.id, authInfo.userId);

  const report = {
    status: "OK",
    judge_account: {
      email: authInfo.email,
      user_id: authInfo.userId,
      created: authInfo.created,
      password_synced: passwordSynced,
      setup_note: authInfo.setupNote,
    },
    business_workspace: {
      id: business.id,
      name: business.name,
      entry_token: business.entry_token,
      is_demo: business.is_demo,
      is_system_managed: business.is_system_managed,
      created: bizCreated,
    },
    seeded_dataset: seedInfo,
    normal_registration_preserved: true,
  };

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error("Judge demo seed failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
