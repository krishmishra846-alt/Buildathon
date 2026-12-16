-- LeadPulse AI — Initial PostgreSQL Schema & Row Level Security
-- Reproducible migration for Supabase

create extension if not exists "pgcrypto";

-- Helper function for updated_at timestamps
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. BUSINESSES
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  name text not null,
  industry text not null,
  services text[] not null default '{}',
  target_customers text,
  location text,
  preferred_language text not null default 'English',
  preferred_tone text not null default 'Professional & Friendly',
  typical_min_value numeric(12,2) not null default 1000,
  typical_max_value numeric(12,2) not null default 50000,
  currency text not null default 'INR',
  entry_token text unique,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_businesses_owner_id on public.businesses(owner_id);
create index if not exists idx_businesses_entry_token on public.businesses(entry_token);

create trigger trg_businesses_updated_at
  before update on public.businesses
  for each row execute function public.set_updated_at();

-- 2. LEADS
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  full_name text not null,
  phone text,
  email text,
  telegram_username text,
  telegram_user_id text,
  source text not null default 'manual' check (source in ('telegram', 'manual', 'csv', 'website', 'whatsapp_future')),
  service_interest text not null,
  notes text,
  location text,
  urgency text check (urgency in ('immediate', 'this_week', 'this_month', 'exploring')),
  timeline text,
  stated_budget text,
  estimated_value numeric(12,2) not null default 0,
  status text not null default 'New' check (status in ('New', 'Contacted', 'Qualified', 'Converted', 'Lost')),
  lead_score integer not null default 0 check (lead_score >= 0 and lead_score <= 100),
  score_band text not null default 'Cold' check (score_band in ('Hot', 'Warm', 'Cold')),
  score_breakdown jsonb not null default '{}'::jsonb,
  ai_summary text,
  recommended_action text,
  is_demo boolean not null default false,
  next_follow_up_at timestamptz,
  last_contacted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_leads_business_id on public.leads(business_id);
create index if not exists idx_leads_status on public.leads(business_id, status);
create index if not exists idx_leads_score on public.leads(business_id, lead_score desc);
create index if not exists idx_leads_next_follow_up on public.leads(business_id, next_follow_up_at);

create trigger trg_leads_updated_at
  before update on public.leads
  for each row execute function public.set_updated_at();

-- 3. LEAD ACTIVITIES
create table if not exists public.lead_activities (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  activity_type text not null,
  title text not null,
  description text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_lead_activities_lead_id on public.lead_activities(lead_id, created_at desc);
create index if not exists idx_lead_activities_business_id on public.lead_activities(business_id, created_at desc);

-- 4. CONVERSATIONS
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  channel text not null default 'telegram' check (channel in ('telegram', 'whatsapp')),
  external_chat_id text not null,
  external_user_id text,
  external_username text,
  customer_name text,
  agent_mode text not null default 'ai' check (agent_mode in ('ai', 'human')),
  status text not null default 'open' check (status in ('open', 'resolved', 'archived')),
  intake_state jsonb not null default '{}'::jsonb,
  unread_count integer not null default 0,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, channel, external_chat_id)
);

create index if not exists idx_conversations_business_id on public.conversations(business_id, last_message_at desc);
create index if not exists idx_conversations_lead_id on public.conversations(lead_id);

create trigger trg_conversations_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

-- 5. CONVERSATION MESSAGES
create table if not exists public.conversation_messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  direction text not null check (direction in ('inbound', 'outbound')),
  sender_type text not null check (sender_type in ('customer', 'ai', 'human', 'system')),
  content text not null,
  external_message_id text,
  external_update_id bigint,
  delivery_status text not null default 'sent' check (delivery_status in ('received', 'sent', 'failed', 'pending')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_conversation_messages_conv_id on public.conversation_messages(conversation_id, created_at asc);
create index if not exists idx_conversation_messages_business_id on public.conversation_messages(business_id, created_at desc);

-- 6. TELEGRAM UPDATES (Deduplication)
create table if not exists public.telegram_updates (
  update_id bigint primary key,
  status text not null default 'processing' check (status in ('processing', 'processed', 'failed')),
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text
);

-- 7. CHANNEL CONNECTIONS
create table if not exists public.channel_connections (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  channel text not null check (channel in ('telegram', 'whatsapp')),
  account_name text,
  is_active boolean not null default false,
  config_metadata jsonb not null default '{}'::jsonb,
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, channel)
);

create trigger trg_channel_connections_updated_at
  before update on public.channel_connections
  for each row execute function public.set_updated_at();

-- 8. FOLLOW-UP DRAFTS
create table if not exists public.follow_up_drafts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  channel text not null default 'whatsapp' check (channel in ('telegram', 'whatsapp', 'phone', 'email')),
  message_text text not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'completed', 'cancelled')),
  due_at timestamptz not null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_follow_up_drafts_business on public.follow_up_drafts(business_id, due_at asc);

create trigger trg_follow_up_drafts_updated_at
  before update on public.follow_up_drafts
  for each row execute function public.set_updated_at();

-- 9. CAMPAIGN DRAFTS
create table if not exists public.campaign_drafts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  service_name text not null,
  campaign_goal text not null,
  target_audience text not null,
  offer_details text,
  platform text not null,
  language text not null default 'English',
  tone text not null default 'Professional & Friendly',
  generated_content jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_campaign_drafts_business on public.campaign_drafts(business_id, created_at desc);

create trigger trg_campaign_drafts_updated_at
  before update on public.campaign_drafts
  for each row execute function public.set_updated_at();

-- ==========================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ==========================================

alter table public.businesses enable row level security;
alter table public.leads enable row level security;
alter table public.lead_activities enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_messages enable row level security;
alter table public.telegram_updates enable row level security;
alter table public.channel_connections enable row level security;
alter table public.follow_up_drafts enable row level security;
alter table public.campaign_drafts enable row level security;

-- Helper function to check business ownership
create or replace function public.is_business_owner(target_business_id uuid)
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1
    from public.businesses b
    where b.id = target_business_id
      and b.owner_id = auth.uid()
  );
$$;

-- Businesses policies
create policy "Owners can view own businesses"
  on public.businesses for select
  using (owner_id = auth.uid());

create policy "Owners can insert own businesses"
  on public.businesses for insert
  with check (owner_id = auth.uid());

create policy "Owners can update own businesses"
  on public.businesses for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "Owners can delete own businesses"
  on public.businesses for delete
  using (owner_id = auth.uid());

-- Leads policies
create policy "Owners can manage own leads"
  on public.leads for all
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- Lead activities policies
create policy "Owners can manage own lead activities"
  on public.lead_activities for all
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- Conversations policies
create policy "Owners can manage own conversations"
  on public.conversations for all
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- Conversation messages policies
create policy "Owners can manage own conversation messages"
  on public.conversation_messages for all
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- Channel connections policies
create policy "Owners can manage own channel connections"
  on public.channel_connections for all
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- Follow-up drafts policies
create policy "Owners can manage own follow-up drafts"
  on public.follow_up_drafts for all
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- Campaign drafts policies
create policy "Owners can manage own campaign drafts"
  on public.campaign_drafts for all
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- Note: telegram_updates has RLS enabled and NO client policies;
-- only service_role (server-side webhook) accesses it.
