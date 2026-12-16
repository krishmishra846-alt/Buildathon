-- LeadPulse AI — Permanent Judge Demo Workspace & Demo Seed Tracking

alter table public.businesses
  add column if not exists is_system_managed boolean not null default false;

alter table public.leads
  add column if not exists demo_seed_id text;

alter table public.conversations
  add column if not exists demo_seed_id text;

alter table public.payments
  add column if not exists demo_seed_id text;

alter table public.payment_installments
  add column if not exists demo_seed_id text;

alter table public.payment_verification_requests
  add column if not exists demo_seed_id text;

alter table public.follow_up_drafts
  add column if not exists demo_seed_id text;

create index if not exists idx_leads_demo_seed_id on public.leads(business_id, demo_seed_id) where demo_seed_id is not null;
create index if not exists idx_conversations_demo_seed_id on public.conversations(business_id, demo_seed_id) where demo_seed_id is not null;
create index if not exists idx_payments_demo_seed_id on public.payments(business_id, demo_seed_id) where demo_seed_id is not null;
create index if not exists idx_installments_demo_seed_id on public.payment_installments(business_id, demo_seed_id) where demo_seed_id is not null;
create index if not exists idx_verifications_demo_seed_id on public.payment_verification_requests(business_id, demo_seed_id) where demo_seed_id is not null;
create index if not exists idx_followups_demo_seed_id on public.follow_up_drafts(business_id, demo_seed_id) where demo_seed_id is not null;
