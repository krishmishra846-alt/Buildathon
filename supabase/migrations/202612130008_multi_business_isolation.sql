-- LeadPulse AI — Multi-Business Telegram Isolation, Context Routing & Attribution

-- 1. Ensure businesses has is_active flag
alter table public.businesses
  add column if not exists is_active boolean not null default true;

-- 2. TELEGRAM CUSTOMER LINKS (one Telegram user -> multiple business-scoped relationships)
create table if not exists public.telegram_customer_links (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  telegram_user_id text not null,
  telegram_chat_id text not null,
  telegram_username text,
  linked_at timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  is_active boolean not null default true,
  unique (business_id, telegram_user_id, telegram_chat_id)
);

create index if not exists idx_tg_customer_links_user
  on public.telegram_customer_links(telegram_user_id, telegram_chat_id, is_active);

-- 3. TELEGRAM CHAT CONTEXT (explicit active business per Telegram chat)
create table if not exists public.telegram_chat_context (
  id uuid primary key default gen_random_uuid(),
  telegram_user_id text not null,
  telegram_chat_id text not null,
  active_business_id uuid references public.businesses(id) on delete set null,
  pending_switch_business_id uuid references public.businesses(id) on delete set null,
  selected_at timestamptz not null default now(),
  unique (telegram_user_id, telegram_chat_id)
);

-- 4. Expand conversation_messages.sender_type to include owner & automation
alter table public.conversation_messages
  drop constraint if exists conversation_messages_sender_type_check;

alter table public.conversation_messages
  add constraint conversation_messages_sender_type_check
  check (sender_type in ('customer', 'ai', 'owner', 'automation', 'human', 'system'));

-- Validate that message.business_id strictly matches conversation.business_id
create or replace function public.enforce_message_business_match()
returns trigger
language plpgsql
as $$
declare
  v_conv_biz uuid;
begin
  select business_id into v_conv_biz
  from public.conversations
  where id = new.conversation_id;

  if v_conv_biz is null or v_conv_biz <> new.business_id then
    raise exception 'Cross-business message rejected: message business_id (%) does not match conversation business_id (%)',
      new.business_id, v_conv_biz;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_verify_message_business_match on public.conversation_messages;
create trigger trg_verify_message_business_match
  before insert on public.conversation_messages
  for each row execute function public.enforce_message_business_match();

-- 5. Extend payment_reminder_logs with logical_send_id & sender_source
alter table public.payment_reminder_logs
  add column if not exists logical_send_id text,
  add column if not exists sender_source text not null default 'cron';

create unique index if not exists idx_payment_reminder_logs_logical_send
  on public.payment_reminder_logs(logical_send_id)
  where logical_send_id is not null;

-- 6. RLS on new tables
alter table public.telegram_customer_links enable row level security;
alter table public.telegram_chat_context enable row level security;

create policy "Owners can view own telegram customer links"
  on public.telegram_customer_links for select
  using (public.is_business_owner(business_id));

-- Safe backfill of existing telegram conversations into telegram_customer_links (no reassignment)
insert into public.telegram_customer_links (
  business_id,
  telegram_user_id,
  telegram_chat_id,
  telegram_username,
  linked_at,
  last_used_at,
  is_active
)
select
  c.business_id,
  coalesce(c.external_user_id, c.external_chat_id),
  c.external_chat_id,
  c.external_username,
  c.created_at,
  c.last_message_at,
  true
from public.conversations c
where c.channel = 'telegram'
  and c.external_chat_id is not null
on conflict (business_id, telegram_user_id, telegram_chat_id) do nothing;
