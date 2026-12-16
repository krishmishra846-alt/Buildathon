-- LeadPulse AI — Deal Negotiation & Payment Management Migration
-- Extends leads and adds payments + payment_installments with RLS

-- 1. Extend leads with deal negotiation & payment fields
alter table public.leads
  add column if not exists initial_estimated_value numeric(12,2),
  add column if not exists quoted_amount numeric(12,2),
  add column if not exists final_deal_value numeric(12,2),
  add column if not exists discount_amount numeric(12,2) not null default 0,
  add column if not exists discount_reason text,
  add column if not exists payment_status text not null default 'pending'
    check (payment_status in ('pending', 'partially_paid', 'paid', 'overdue', 'failed', 'refunded'));

-- 2. PAYMENT INSTALLMENTS
create table if not exists public.payment_installments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  installment_number integer not null check (installment_number >= 1),
  due_date date not null,
  amount_due numeric(12,2) not null check (amount_due > 0),
  amount_paid numeric(12,2) not null default 0 check (amount_paid >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'partially_paid', 'paid', 'overdue')),
  notes text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (lead_id, installment_number)
);

create index if not exists idx_payment_installments_business on public.payment_installments(business_id, due_date asc);
create index if not exists idx_payment_installments_lead on public.payment_installments(lead_id, installment_number asc);

-- 3. PAYMENTS (Immutable Financial Ledger)
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  installment_id uuid references public.payment_installments(id) on delete set null,
  amount numeric(12,2) not null check (amount > 0),
  payment_method text not null
    check (payment_method in ('Cash', 'UPI', 'Bank transfer', 'Card', 'Other')),
  payment_date timestamptz not null default now(),
  transaction_reference text,
  status text not null default 'paid'
    check (status in ('pending', 'partially_paid', 'paid', 'overdue', 'failed', 'refunded')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_payments_business on public.payments(business_id, payment_date desc);
create index if not exists idx_payments_lead on public.payments(lead_id, payment_date desc);

-- Prevent duplicate non-empty transaction references within the same business
create unique index if not exists idx_payments_unique_tx_ref
  on public.payments(business_id, transaction_reference)
  where transaction_reference is not null and btrim(transaction_reference) <> '';

-- 4. ROW LEVEL SECURITY
alter table public.payment_installments enable row level security;
alter table public.payments enable row level security;

create policy "Owners can manage own payment installments"
  on public.payment_installments for all
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

create policy "Owners can view and insert own payments"
  on public.payments for select
  using (public.is_business_owner(business_id));

create policy "Owners can insert own payments"
  on public.payments for insert
  with check (public.is_business_owner(business_id));
