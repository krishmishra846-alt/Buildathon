import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const REQUIRED_CONFIRMATION = "RESET LEADPULSE AI PRODUCTION DATA";

const TABLES_IN_DELETE_ORDER = [
  "payment_verification_evidence",
  "payment_audit_logs",
  "payment_reminder_logs",
  "deal_thank_you_logs",
  "payment_verification_requests",
  "payments",
  "payment_installments",
  "daily_briefing_logs",
  "owner_telegram_links",
  "business_payment_settings",
  "telegram_chat_context",
  "telegram_customer_links",
  "follow_up_drafts",
  "campaign_drafts",
  "lead_activities",
  "conversation_messages",
  "conversations",
  "leads",
  "channel_connections",
  "telegram_updates",
  "businesses",
] as const;

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const idx = line.indexOf("=");
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

async function listBucketFiles(
  sb: SupabaseClient,
  bucket: string,
  prefix = ""
): Promise<string[]> {
  const paths: string[] = [];
  const { data, error } = await sb.storage.from(bucket).list(prefix, { limit: 1000 });
  if (error || !data) return paths;

  for (const item of data) {
    const fullPath = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.id === null) {
      const nested = await listBucketFiles(sb, bucket, fullPath);
      paths.push(...nested);
    } else {
      paths.push(fullPath);
    }
  }
  return paths;
}

function findLatestBackup(): string | null {
  const backupsRoot = path.join(process.cwd(), "backups");
  if (!fs.existsSync(backupsRoot)) return null;
  const dirs = fs
    .readdirSync(backupsRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()
    .reverse();

  for (const dir of dirs) {
    const candidate = path.join(backupsRoot, dir, "database-backup.json");
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

async function deleteAllRowsFromTable(sb: SupabaseClient, table: string): Promise<number> {
  const { count: beforeCount, error: countErr } = await sb
    .from(table)
    .select("*", { count: "exact", head: true });
  if (countErr) {
    throw new Error(`Failed counting ${table}: ${countErr.message}`);
  }

  const total = beforeCount ?? 0;
  if (total === 0) return 0;

  // All tables use UUID `id` except `telegram_updates` (`update_id` bigint)
  if (table === "telegram_updates") {
    const { error } = await sb.from(table).delete().gte("update_id", 0);
    if (error) throw new Error(`Failed deleting ${table}: ${error.message}`);
  } else {
    const { error } = await sb
      .from(table)
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000");
    if (error) throw new Error(`Failed deleting ${table}: ${error.message}`);
  }

  return total;
}

function promptLine(question: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function main() {
  loadEnvLocal();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || "(unset)";

  if (!supabaseUrl || !serviceKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
    process.exit(1);
  }

  const projectRef = new URL(supabaseUrl).hostname.split(".")[0];
  const expectedRefArg = process.argv.find((a) => a.startsWith("--project-ref="));
  if (expectedRefArg) {
    const expectedRef = expectedRefArg.split("=")[1]?.trim();
    if (expectedRef && expectedRef !== projectRef) {
      console.error(`Project ref mismatch: expected ${expectedRef}, got ${projectRef}`);
      process.exit(1);
    }
  }

  const backupPath = findLatestBackup();
  if (!backupPath) {
    console.error("No backup found in backups/*/database-backup.json. Create a backup before resetting.");
    process.exit(1);
  }

  const sb = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  console.log("=== LeadPulse AI Factory Reset ===");
  console.log(`Supabase Project Ref : ${projectRef}`);
  console.log(`Supabase URL         : ${supabaseUrl}`);
  console.log(`Application URL      : ${appUrl}`);
  console.log(`Latest Backup        : ${path.relative(process.cwd(), backupPath)}`);

  const tableCounts: Record<string, number> = {};
  for (const table of TABLES_IN_DELETE_ORDER) {
    const { count, error } = await sb
      .from(table)
      .select("*", { count: "exact", head: true });
    if (error) {
      throw new Error(`Inventory failed for ${table}: ${error.message}`);
    }
    tableCounts[table] = count ?? 0;
  }

  const { data: userList, error: userErr } = await sb.auth.admin.listUsers({ perPage: 1000 });
  if (userErr) {
    throw new Error(`Failed listing Auth users: ${userErr.message}`);
  }
  const users = userList?.users ?? [];

  const { data: buckets, error: bucketErr } = await sb.storage.listBuckets();
  if (bucketErr) {
    throw new Error(`Failed listing storage buckets: ${bucketErr.message}`);
  }

  const storageByBucket: Record<string, string[]> = {};
  let totalStorageObjects = 0;
  for (const b of buckets ?? []) {
    const files = await listBucketFiles(sb, b.id);
    storageByBucket[b.id] = files;
    totalStorageObjects += files.length;
  }

  console.log("\nPre-Reset Inventory:");
  console.log(`- Auth Users     : ${users.length}`);
  console.log(`- Businesses     : ${tableCounts.businesses}`);
  console.log(`- Leads          : ${tableCounts.leads}`);
  console.log(`- Payments       : ${tableCounts.payments}`);
  console.log(`- Conversations  : ${tableCounts.conversations}`);
  console.log(`- Storage Files  : ${totalStorageObjects}`);
  console.log("\nFull Table Counts:", JSON.stringify(tableCounts, null, 2));

  const confirmFlag = process.argv.find((a) => a.startsWith("--confirm="));
  const providedConfirmation = confirmFlag
    ? confirmFlag.slice("--confirm=".length)
    : await promptLine(`\nType "${REQUIRED_CONFIRMATION}" to permanently wipe all data: `);

  if (providedConfirmation !== REQUIRED_CONFIRMATION) {
    console.log("Confirmation did not match. Factory reset aborted (no changes made).");
    process.exit(1);
  }

  console.log("\n1. Deleting Storage objects...");
  let deletedStorageFiles = 0;
  for (const [bucket, files] of Object.entries(storageByBucket)) {
    if (files.length === 0) continue;
    const { error: rmErr } = await sb.storage.from(bucket).remove(files);
    if (rmErr) {
      throw new Error(`Storage deletion failed for bucket ${bucket}: ${rmErr.message}`);
    }
    deletedStorageFiles += files.length;
    console.log(`   - Removed ${files.length} file(s) from ${bucket}`);
  }

  console.log("2. Deleting application database records in FK-safe order...");
  const deletedRows: Record<string, number> = {};
  for (const table of TABLES_IN_DELETE_ORDER) {
    const count = await deleteAllRowsFromTable(sb, table);
    deletedRows[table] = count;
    if (count > 0) {
      console.log(`   - Deleted ${count} row(s) from ${table}`);
    }
  }

  console.log("3. Deleting Supabase Auth users via Admin API...");
  let deletedAuthUsers = 0;
  for (const user of users) {
    const { error: delUserErr } = await sb.auth.admin.deleteUser(user.id);
    if (delUserErr) {
      throw new Error(`Failed deleting auth user ${user.email ?? user.id}: ${delUserErr.message}`);
    }
    deletedAuthUsers += 1;
    console.log(`   - Deleted auth user: ${user.email ?? user.id}`);
  }

  console.log("\n4. Running post-reset verification...");
  const remainingTables: Record<string, number> = {};
  for (const table of TABLES_IN_DELETE_ORDER) {
    const { count, error } = await sb
      .from(table)
      .select("*", { count: "exact", head: true });
    if (error) {
      throw new Error(`Post-reset check failed for ${table}: ${error.message}`);
    }
    remainingTables[table] = count ?? 0;
    if ((count ?? 0) > 0) {
      throw new Error(`Post-reset verification failed: ${table} still has ${count} row(s).`);
    }
  }

  const { data: remainingUsersRes } = await sb.auth.admin.listUsers({ perPage: 1000 });
  const remainingUsersCount = remainingUsersRes?.users?.length ?? 0;
  if (remainingUsersCount > 0) {
    throw new Error(`Post-reset verification failed: ${remainingUsersCount} auth user(s) remain.`);
  }

  let remainingStorageFiles = 0;
  for (const b of buckets ?? []) {
    const left = await listBucketFiles(sb, b.id);
    remainingStorageFiles += left.length;
    if (left.length > 0) {
      throw new Error(`Post-reset verification failed: bucket ${b.id} still has ${left.length} file(s).`);
    }
  }

  const report = {
    status: "SUCCESS",
    reset_at: new Date().toISOString(),
    project_ref: projectRef,
    backup_location: path.relative(process.cwd(), backupPath).replace(/\\/g, "/"),
    deleted: {
      auth_users: deletedAuthUsers,
      businesses: deletedRows.businesses ?? 0,
      leads: deletedRows.leads ?? 0,
      payments: deletedRows.payments ?? 0,
      conversations: deletedRows.conversations ?? 0,
      storage_files: deletedStorageFiles,
      tables: deletedRows,
    },
    verified_remaining: {
      auth_users: remainingUsersCount,
      storage_files: remainingStorageFiles,
      tables_non_zero: Object.entries(remainingTables).filter(([, c]) => c > 0).length,
    },
  };

  console.log("\n=== Reset Audit Report ===");
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error("\nFACTORY RESET FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
