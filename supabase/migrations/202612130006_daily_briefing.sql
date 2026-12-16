-- LeadPulse AI — Owner Telegram Linking & AI Business Daily Briefing

create table if not exists public.owner_telegram_links (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses(id) on delete cascade,
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  link_token text unique,
  link_token_expires_at timestamptz,
  telegram_user_id text,
  telegram_chat_id text,
  telegram_username text,
  is_verified boolean not null default false,
  daily_briefing_enabled boolean not null default true,
  timezone text not null default 'Asia/Kolkata',
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_owner_telegram_links_updated_at
  before update on public.owner_telegram_links
  for each row execute function public.set_updated_at();

create table if not exists public.daily_briefing_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  briefing_date date not null,
  channel text not null default 'telegram',
  status text not null default 'sent' check (status in ('sent', 'failed', 'skipped')),
  telegram_message_id text,
  summary_text text,
  sent_at timestamptz,
  error_message text,
  created_at timestamptz not null default now(),
  unique (business_id, briefing_date, channel)
);

alter table public.owner_telegram_links enable row level security;
alter table public.daily_briefing_logs enable row level security;

create policy "Owners can manage own telegram link"
  on public.owner_telegram_links for all
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

create policy "Owners can view own daily briefing logs"
  on public.daily_briefing_logs for select
  using (public.is_business_owner(business_id));
