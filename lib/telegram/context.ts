import type { SupabaseClient } from "@supabase/supabase-js";
import type { Business, Conversation } from "@/types/database";

export type ContextResolutionResult =
  | { status: "resolved"; business: Business; switched?: boolean }
  | { status: "confirm_switch"; targetBusiness: Business; currentBusinessName: string | null }
  | { status: "needs_selection"; businesses: Business[] }
  | { status: "invalid_token" };

export async function getCustomerLinkedBusinesses(
  supabaseAdmin: SupabaseClient,
  chatId: string,
  telegramUserId: string | null
): Promise<Business[]> {
  const uid = telegramUserId || chatId;
  const bizIds = new Set<string>();

  const { data: links } = await supabaseAdmin
    .from("telegram_customer_links")
    .select("business_id")
    .eq("telegram_chat_id", chatId)
    .eq("telegram_user_id", uid)
    .eq("is_active", true);

  for (const row of links ?? []) {
    if (row.business_id) bizIds.add(row.business_id);
  }

  // Fallback check on conversations for backwards compatibility
  if (bizIds.size === 0) {
    const { data: convs } = await supabaseAdmin
      .from("conversations")
      .select("business_id")
      .eq("channel", "telegram")
      .eq("external_chat_id", chatId);
    for (const c of convs ?? []) {
      if (c.business_id) bizIds.add(c.business_id);
    }
  }

  if (bizIds.size === 0) return [];

  const { data: businesses } = await supabaseAdmin
    .from("businesses")
    .select("*")
    .in("id", Array.from(bizIds))
    .order("name", { ascending: true });

  return ((businesses ?? []) as Business[]).filter((b) => b.is_active !== false);
}

export async function upsertCustomerLinkAndContext(params: {
  supabaseAdmin: SupabaseClient;
  businessId: string;
  chatId: string;
  telegramUserId: string | null;
  username: string | null;
}): Promise<void> {
  const uid = params.telegramUserId || params.chatId;
  const now = new Date().toISOString();

  await params.supabaseAdmin.from("telegram_customer_links").upsert(
    {
      business_id: params.businessId,
      telegram_user_id: uid,
      telegram_chat_id: params.chatId,
      telegram_username: params.username,
      last_used_at: now,
      is_active: true,
    },
    { onConflict: "business_id,telegram_user_id,telegram_chat_id" }
  );

  await params.supabaseAdmin.from("telegram_chat_context").upsert(
    {
      telegram_user_id: uid,
      telegram_chat_id: params.chatId,
      active_business_id: params.businessId,
      pending_switch_business_id: null,
      selected_at: now,
    },
    { onConflict: "telegram_user_id,telegram_chat_id" }
  );
}

export async function resolveActiveBusinessContext(params: {
  supabaseAdmin: SupabaseClient;
  chatId: string;
  telegramUserId: string | null;
  username: string | null;
  startToken?: string | null;
}): Promise<ContextResolutionResult> {
  const { supabaseAdmin, chatId, telegramUserId, username, startToken } = params;
  const uid = telegramUserId || chatId;

  const { data: ctx } = await supabaseAdmin
    .from("telegram_chat_context")
    .select("*")
    .eq("telegram_user_id", uid)
    .eq("telegram_chat_id", chatId)
    .maybeSingle();

  // 1. Explicit deep-link start token (/start <opaque_token> or reserved /start demo)
  if (startToken && startToken.trim().length > 0) {
    const cleanToken = startToken.trim();
    let targetBiz: Business | null = null;

    if (cleanToken === "demo") {
      const { data: sysDemo } = await supabaseAdmin
        .from("businesses")
        .select("*")
        .eq("is_demo", true)
        .eq("is_system_managed", true)
        .limit(1)
        .maybeSingle();
      targetBiz = (sysDemo as Business | null) ?? null;
    }

    if (!targetBiz) {
      const { data: byToken } = await supabaseAdmin
        .from("businesses")
        .select("*")
        .eq("entry_token", cleanToken)
        .limit(1)
        .maybeSingle();
      targetBiz = (byToken as Business | null) ?? null;
    }

    if (!targetBiz || targetBiz.is_active === false) {
      return { status: "invalid_token" };
    }

    // If customer is currently active in a DIFFERENT business, ask explicit confirmation
    if (ctx?.active_business_id && ctx.active_business_id !== targetBiz.id) {
      const { data: currBiz } = await supabaseAdmin
        .from("businesses")
        .select("name")
        .eq("id", ctx.active_business_id)
        .maybeSingle();

      await supabaseAdmin
        .from("telegram_chat_context")
        .update({ pending_switch_business_id: targetBiz.id })
        .eq("id", ctx.id);

      return {
        status: "confirm_switch",
        targetBusiness: targetBiz as Business,
        currentBusinessName: currBiz?.name ?? null,
      };
    }

    await upsertCustomerLinkAndContext({
      supabaseAdmin,
      businessId: targetBiz.id,
      chatId,
      telegramUserId,
      username,
    });

    return { status: "resolved", business: targetBiz as Business };
  }

  // 2. Existing explicit active_business_id in telegram_chat_context
  if (ctx?.active_business_id) {
    const { data: activeBiz } = await supabaseAdmin
      .from("businesses")
      .select("*")
      .eq("id", ctx.active_business_id)
      .maybeSingle();

    if (activeBiz && (activeBiz as Business).is_active !== false) {
      return { status: "resolved", business: activeBiz as Business };
    }
  }

  // 3. No active context yet -> check customer's linked businesses (NEVER guess if > 1)
  const linkedBusinesses = await getCustomerLinkedBusinesses(supabaseAdmin, chatId, telegramUserId);
  if (linkedBusinesses.length > 1) {
    return { status: "needs_selection", businesses: linkedBusinesses };
  }

  if (linkedBusinesses.length === 1) {
    await upsertCustomerLinkAndContext({
      supabaseAdmin,
      businessId: linkedBusinesses[0].id,
      chatId,
      telegramUserId,
      username,
    });
    return { status: "resolved", business: linkedBusinesses[0] };
  }

  // 4. Brand-new customer without token -> fallback to demo business if present
  const { data: demoBiz } = await supabaseAdmin
    .from("businesses")
    .select("*")
    .eq("entry_token", "demo")
    .limit(1)
    .maybeSingle();

  if (demoBiz && (demoBiz as Business).is_active !== false) {
    await upsertCustomerLinkAndContext({
      supabaseAdmin,
      businessId: demoBiz.id,
      chatId,
      telegramUserId,
      username,
    });
    return { status: "resolved", business: demoBiz as Business };
  }

  return { status: "needs_selection", businesses: [] };
}

export async function getOrCreateBusinessConversation(params: {
  supabaseAdmin: SupabaseClient;
  businessId: string;
  chatId: string;
  userId: string | null;
  username: string | null;
  displayName: string | null;
}): Promise<Conversation> {
  const { supabaseAdmin, businessId, chatId, userId, username, displayName } = params;

  const { data: existingConv } = await supabaseAdmin
    .from("conversations")
    .select("*")
    .eq("business_id", businessId)
    .eq("channel", "telegram")
    .eq("external_chat_id", chatId)
    .maybeSingle();

  if (existingConv) {
    return existingConv as Conversation;
  }

  const { data: created, error } = await supabaseAdmin
    .from("conversations")
    .insert({
      business_id: businessId,
      channel: "telegram",
      external_chat_id: chatId,
      external_user_id: userId,
      external_username: username,
      customer_name: displayName,
      agent_mode: "ai",
      status: "open",
      intake_state: {},
    })
    .select("*")
    .single();

  if (error || !created) {
    throw new Error(error?.message || "Failed to create business-scoped conversation");
  }

  return created as Conversation;
}
