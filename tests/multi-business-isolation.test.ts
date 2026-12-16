import { describe, expect, it } from "vitest";
import {
  getOrCreateBusinessConversation,
  resolveActiveBusinessContext,
  upsertCustomerLinkAndContext,
} from "@/lib/telegram/context";
import { verifyCustomerOwnsLead } from "@/lib/telegram/customer-commands";
import type { Business, Conversation, Lead } from "@/types/database";

// Lightweight in-memory Supabase Admin mock for multi-tenant isolation tests
function createInMemorySupabase() {
  const huwuah: Business = {
    id: "biz-huwuah",
    owner_id: "owner-a",
    name: "Huwuah",
    industry: "Home Services",
    services: ["Plumbing", "Electrical"],
    target_customers: "Homeowners",
    location: "Pune",
    preferred_language: "English",
    preferred_tone: "Friendly",
    typical_min_value: 500,
    typical_max_value: 20000,
    currency: "INR",
    entry_token: "tok_huwuah",
    is_demo: false,
    is_active: true,
    created_at: "2026-12-12T10:00:00Z",
    updated_at: "2026-12-12T10:00:00Z",
  };
  const acWala: Business = {
    ...huwuah,
    id: "biz-acwala",
    owner_id: "owner-b",
    name: "Ac wala",
    industry: "AC Repair",
    services: ["Split AC Installation"],
    entry_token: "tok_acwala",
  };

  const tables: Record<string, Record<string, unknown>[]> = {
    businesses: [huwuah as unknown as Record<string, unknown>, acWala as unknown as Record<string, unknown>],
    telegram_customer_links: [],
    telegram_chat_context: [],
    conversations: [],
    leads: [
      {
        id: "lead-huwuah-1",
        business_id: "biz-huwuah",
        full_name: "Ugug",
        service_interest: "Plumbing",
        telegram_user_id: "7171474239",
        status: "New",
        estimated_value: 2000,
        lead_score: 60,
        score_band: "Warm",
        score_breakdown: {},
        is_demo: false,
        created_at: "2026-12-12T10:00:00Z",
        updated_at: "2026-12-12T10:00:00Z",
      },
      {
        id: "lead-acwala-1",
        business_id: "biz-acwala",
        full_name: "Whiteghost",
        service_interest: "Split AC Installation",
        telegram_user_id: "7171474239",
        status: "Converted",
        estimated_value: 24000,
        final_deal_value: 24000,
        lead_score: 58,
        score_band: "Warm",
        score_breakdown: {},
        is_demo: false,
        created_at: "2026-12-12T10:00:00Z",
        updated_at: "2026-12-12T10:00:00Z",
      },
    ],
  };

  const makeQuery = (table: string) => {
    let rows = [...(tables[table] ?? [])];
    const filters: ((r: Record<string, unknown>) => boolean)[] = [];

    const builder: Record<string, unknown> = {
      select: () => builder,
      eq: (col: string, val: unknown) => {
        filters.push((r) => r[col] === val);
        return builder;
      },
      in: (col: string, vals: unknown[]) => {
        filters.push((r) => vals.includes(r[col]));
        return builder;
      },
      or: (expr: string) => {
        const parts = expr.split(",").map((p) => {
          const [c, , v] = p.split(".");
          return { c, v };
        });
        filters.push((r) => parts.some((p) => String(r[p.c]) === p.v));
        return builder;
      },
      order: () => builder,
      limit: () => builder,
      maybeSingle: async () => {
        const res = rows.filter((r) => filters.every((f) => f(r)));
        return { data: res[0] ?? null, error: null };
      },
      single: async () => {
        const res = rows.filter((r) => filters.every((f) => f(r)));
        return { data: res[0] ?? null, error: res[0] ? null : { message: "Not found" } };
      },
      then: (resolve: (v: { data: unknown[]; error: null }) => void) => {
        const res = rows.filter((r) => filters.every((f) => f(r)));
        resolve({ data: res, error: null });
      },
      upsert: async (payload: Record<string, unknown>, opts?: { onConflict?: string }) => {
        const keys = opts?.onConflict?.split(",").map((k) => k.trim()) ?? [];
        const idx = tables[table].findIndex((r) =>
          keys.length > 0 ? keys.every((k) => r[k] === payload[k]) : false
        );
        if (idx >= 0) {
          tables[table][idx] = { ...tables[table][idx], ...payload };
        } else {
          tables[table].push({ id: `${table}-${tables[table].length + 1}`, ...payload });
        }
        return { data: payload, error: null };
      },
      insert: (payload: Record<string, unknown>) => {
        const inserted = { id: `${table}-${tables[table].length + 1}`, ...payload };
        tables[table].push(inserted);
        rows = [inserted];
        return {
          select: () => ({
            single: async () => ({ data: inserted, error: null }),
          }),
        };
      },
      update: (patch: Record<string, unknown>) => ({
        eq: (col: string, val: unknown) => {
          for (let i = 0; i < tables[table].length; i++) {
            if (tables[table][i][col] === val) {
              tables[table][i] = { ...tables[table][i], ...patch };
            }
          }
          return { data: null, error: null };
        },
      }),
    };
    return builder;
  };

  return {
    from: (table: string) => makeQuery(table),
    _tables: tables,
  };
}

describe("Multi-Business Telegram Isolation (Tests A-I)", () => {
  it("isolates Huwuah and Ac wala for the same Telegram user and requires explicit switch confirmation", async () => {
    const db = createInMemorySupabase();
    const supabaseAdmin = db as unknown as Parameters<typeof resolveActiveBusinessContext>[0]["supabaseAdmin"];

    // TEST A: Customer starts Huwuah deep link
    const r1 = await resolveActiveBusinessContext({
      supabaseAdmin,
      chatId: "7171474239",
      telegramUserId: "7171474239",
      username: "Ugug12507",
      startToken: "tok_huwuah",
    });
    expect(r1.status).toBe("resolved");
    if (r1.status === "resolved") expect(r1.business.name).toBe("Huwuah");

    const convHuwuah = await getOrCreateBusinessConversation({
      supabaseAdmin,
      businessId: "biz-huwuah",
      chatId: "7171474239",
      userId: "7171474239",
      username: "Ugug12507",
      displayName: "Ugug",
    });
    // Set Huwuah to human mode
    (db._tables.conversations[0] as unknown as Conversation).agent_mode = "human";

    // TEST B: Same Telegram user opens Ac wala deep link -> must ask explicit switch confirmation
    const r2 = await resolveActiveBusinessContext({
      supabaseAdmin,
      chatId: "7171474239",
      telegramUserId: "7171474239",
      username: "Ugug12507",
      startToken: "tok_acwala",
    });
    expect(r2.status).toBe("confirm_switch");
    if (r2.status === "confirm_switch") {
      expect(r2.targetBusiness.name).toBe("Ac wala");
      expect(r2.currentBusinessName).toBe("Huwuah");
    }

    // Confirm switch to Ac wala
    await upsertCustomerLinkAndContext({
      supabaseAdmin,
      businessId: "biz-acwala",
      chatId: "7171474239",
      telegramUserId: "7171474239",
      username: "Ugug12507",
    });
    const convAcWala = await getOrCreateBusinessConversation({
      supabaseAdmin,
      businessId: "biz-acwala",
      chatId: "7171474239",
      userId: "7171474239",
      username: "Ugug12507",
      displayName: "Ugug",
    });

    // TEST E: Huwuah remains in human mode while Ac wala is independently in ai mode
    expect(convHuwuah.id).not.toBe(convAcWala.id);
    expect((db._tables.conversations[0] as unknown as Conversation).agent_mode).toBe("human");
    expect(convAcWala.agent_mode).toBe("ai");

    // TEST D & G: Ac wala context cannot access Huwuah's lead, and vice versa
    const crossCheck1 = await verifyCustomerOwnsLead(
      supabaseAdmin,
      "biz-acwala",
      "7171474239",
      "7171474239",
      "lead-huwuah-1"
    );
    expect(crossCheck1).toBeNull();

    const validCheck = await verifyCustomerOwnsLead(
      supabaseAdmin,
      "biz-acwala",
      "7171474239",
      "7171474239",
      "lead-acwala-1"
    );
    expect((validCheck as Lead | null)?.full_name).toBe("Whiteghost");
  });

  it("rejects invalid or revoked deep-link tokens", async () => {
    const db = createInMemorySupabase();
    const supabaseAdmin = db as unknown as Parameters<typeof resolveActiveBusinessContext>[0]["supabaseAdmin"];

    const res = await resolveActiveBusinessContext({
      supabaseAdmin,
      chatId: "7171474239",
      telegramUserId: "7171474239",
      username: "Ugug12507",
      startToken: "revoked_invalid_token",
    });
    expect(res.status).toBe("invalid_token");
  });
});
