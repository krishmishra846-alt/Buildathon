-- LeadPulse AI — Automated Payment Reminders, Payment Settings & Final Thank-You System

-- 1. Extend leads with customer payment notification consent
alter table public.leads
  add column if not exists payment_notifications_consent boolean not null default true;

-- 2. BUSINESS PAYMENT SETTINGS (Protected by RLS, never exposed publicly)
create table if not exists public.business_payment_settings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses(id) on delete cascade,
  -- UPI Details
  upi_enabled boolean not null default false,
  upi_id text,
  upi_payee_name text,
  upi_qr_path text,
  include_upi_in_reminders boolean not null default true,
  attach_upi_qr_in_reminders boolean not null default true,
  -- Bank Transfer Details
  bank_enabled boolean not null default false,
  bank_account_holder text,
  bank_name text,
  bank_account_number text,
  bank_ifsc_code text,
  bank_branch text,
  bank_account_type text,
  include_bank_in_reminders boolean not null default true,
  -- Notification Preferences
  auto_reminders_enabled boolean not null default true,
  final_thank_you_enabled boolean not null default true,
  overdue_reminders_enabled boolean not null default true,
  reminder_time text not null default '10:00',
  timezone text not null default 'Asia/Kolkata',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_business_payment_settings_updated_at
  before update on public.business_payment_settings
  for each row execute function public.set_updated_at();

-- 3. PAYMENT REMINDER LOGS (Idempotent daily scheduler log)
create table if not exists public.payment_reminder_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  installment_id uuid references public.payment_installments(id) on delete cascade,
  reminder_date date not null,
  reminder_type text not null, -- 'D-4', 'D-3', 'D-2', 'D-1', 'D0', 'overdue', 'manual'
  channel text not null default 'telegram',
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'failed', 'skipped', 'cancelled')),
  telegram_message_id text,
  sent_at timestamptz,
  error_message text,
  retry_count integer not null default 0,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_payment_reminder_logs_unique
  on public.payment_reminder_logs(installment_id, reminder_date, reminder_type, channel)
  where installment_id is not null;

create index if not exists idx_payment_reminder_logs_lead
  on public.payment_reminder_logs(lead_id, created_at desc);

-- 4. CUSTOMER PAYMENT VERIFICATION REQUESTS ("I've Paid" submissions)
create table if not exists public.payment_verification_requests (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  installment_id uuid references public.payment_installments(id) on delete set null,
  conversation_id uuid references public.conversations(id) on delete set null,
  telegram_chat_id text,
  transaction_reference text,
  screenshot_file_id text,
  screenshot_storage_path text,
  claimed_amount numeric(12,2),
  status text not null default 'pending_review'
    check (status in ('pending_review', 'verified', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_payment_verifications_lead
  on public.payment_verification_requests(lead_id, created_at desc);

-- 5. DEAL THANK-YOU LOGS (Idempotent final payment thank-you)
create table if not exists public.deal_thank_you_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  notification_type text not null default 'final_payment_thank_you',
  channel text not null default 'telegram',
  status text not null default 'sent' check (status in ('sent', 'failed')),
  sent_at timestamptz not null default now(),
  telegram_message_id text,
  error_message text,
  created_at timestamptz not null default now(),
  unique (lead_id, notification_type, channel)
);

-- 6. ROW LEVEL SECURITY
alter table public.business_payment_settings enable row level security;
alter table public.payment_reminder_logs enable row level security;
alter table public.payment_verification_requests enable row level security;
alter table public.deal_thank_you_logs enable row level security;

create policy "Owners can manage own payment settings"
  on public.business_payment_settings for all
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

create policy "Owners can view own payment reminder logs"
  on public.payment_reminder_logs for all
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

create policy "Owners can manage own payment verification requests"
  on public.payment_verification_requests for all
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

create policy "Owners can view own deal thank-you logs"
  on public.deal_thank_you_logs for all
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- 7. PRIVATE STORAGE BUCKET FOR UPI QR CODES
insert into storage.buckets (id, name, public)
values ('payment-qr-codes', 'payment-qr-codes', false)
on conflict (id) do nothing;
