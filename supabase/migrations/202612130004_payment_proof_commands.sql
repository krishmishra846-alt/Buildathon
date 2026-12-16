-- LeadPulse AI — Telegram Payment Proof Upload, Evidence Storage & Atomic Verification

-- 1. Extend payment_verification_requests
alter table public.payment_verification_requests
  add column if not exists telegram_user_id text,
  add column if not exists payment_method text,
  add column if not exists rejection_reason text;

-- Migrate any legacy statuses to canonical statuses
update public.payment_verification_requests
set status = 'pending_verification'
where status = 'pending_review';

update public.payment_verification_requests
set status = 'approved'
where status = 'verified';

alter table public.payment_verification_requests
  drop constraint if exists payment_verification_requests_status_check;

alter table public.payment_verification_requests
  alter column status set default 'pending_verification';

alter table public.payment_verification_requests
  add constraint payment_verification_requests_status_check
  check (status in ('pending_verification', 'approved', 'rejected', 'cancelled'));

create index if not exists idx_payment_verifications_business_status
  on public.payment_verification_requests(business_id, status, created_at desc);

create index if not exists idx_payment_verifications_tg_user
  on public.payment_verification_requests(telegram_user_id, created_at desc);

-- 2. PAYMENT VERIFICATION EVIDENCE (multiple images per verification request)
create table if not exists public.payment_verification_evidence (
  id uuid primary key default gen_random_uuid(),
  verification_request_id uuid not null references public.payment_verification_requests(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  storage_bucket text not null default 'payment-evidence',
  storage_path text not null unique,
  original_filename text not null,
  mime_type text not null,
  file_size bigint not null check (file_size > 0 and file_size <= 8388608),
  telegram_file_id text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_payment_evidence_request
  on public.payment_verification_evidence(verification_request_id);

-- 3. PAYMENT AUDIT LOGS (immutable audit trail)
create table if not exists public.payment_audit_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  verification_request_id uuid references public.payment_verification_requests(id) on delete set null,
  payment_id uuid references public.payments(id) on delete set null,
  event_type text not null check (
    event_type in (
      'submission_created',
      'evidence_uploaded',
      'payment_approved',
      'payment_rejected',
      'amount_corrected',
      'payment_record_created'
    )
  ),
  actor_type text not null check (actor_type in ('customer', 'owner', 'system')),
  actor_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_payment_audit_logs_business
  on public.payment_audit_logs(business_id, created_at desc);
create index if not exists idx_payment_audit_logs_lead
  on public.payment_audit_logs(lead_id, created_at desc);

-- 4. RLS POLICIES
alter table public.payment_verification_evidence enable row level security;
alter table public.payment_audit_logs enable row level security;

create policy "Owners can view own payment verification evidence"
  on public.payment_verification_evidence for select
  using (public.is_business_owner(business_id));

create policy "Owners can view own payment audit logs"
  on public.payment_audit_logs for select
  using (public.is_business_owner(business_id));

-- 5. PRIVATE STORAGE BUCKET FOR PAYMENT EVIDENCE
insert into storage.buckets (id, name, public)
values ('payment-evidence', 'payment-evidence', false)
on conflict (id) do nothing;

-- 6. ATOMIC APPROVAL RPC (prevents concurrent/duplicate approvals & duplicate UTRs)
create or replace function public.approve_payment_verification_request(
  p_request_id uuid,
  p_business_id uuid,
  p_reviewer_id uuid,
  p_confirmed_amount numeric,
  p_payment_method text,
  p_transaction_reference text default null,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_req public.payment_verification_requests%rowtype;
  v_lead public.leads%rowtype;
  v_tx_ref text;
  v_dup_id uuid;
  v_gross_collected numeric;
  v_refunded numeric;
  v_final_deal numeric;
  v_outstanding numeric;
  v_payment_id uuid;
  v_payment_status text;
  v_remaining_alloc numeric;
  v_inst public.payment_installments%rowtype;
  v_unpaid numeric;
  v_applied numeric;
  v_new_paid numeric;
  v_inst_status text;
begin
  if p_confirmed_amount is null or p_confirmed_amount <= 0 then
    raise exception 'Confirmed payment amount must be greater than 0';
  end if;

  -- Lock verification request row to prevent concurrent approvals
  select * into v_req
  from public.payment_verification_requests
  where id = p_request_id and business_id = p_business_id
  for update;

  if not found then
    raise exception 'Verification request not found';
  end if;

  if v_req.status <> 'pending_verification' then
    raise exception 'Verification request is already %', v_req.status;
  end if;

  -- Lock lead row
  select * into v_lead
  from public.leads
  where id = v_req.lead_id and business_id = p_business_id
  for update;

  if not found then
    raise exception 'Associated lead not found';
  end if;

  -- Check duplicate UTR within same business
  v_tx_ref := nullif(btrim(coalesce(p_transaction_reference, v_req.transaction_reference)), '');
  if v_tx_ref is not null then
    select id into v_dup_id
    from public.payments
    where business_id = p_business_id
      and transaction_reference = v_tx_ref
      and status in ('paid', 'partially_paid')
    limit 1;

    if v_dup_id is not null then
      raise exception 'Duplicate UTR/transaction reference "%" already approved', v_tx_ref;
    end if;
  end if;

  -- Compute current outstanding balance
  select
    coalesce(sum(case when status in ('paid', 'partially_paid') then amount else 0 end), 0),
    coalesce(sum(case when status = 'refunded' then amount else 0 end), 0)
  into v_gross_collected, v_refunded
  from public.payments
  where lead_id = v_lead.id and business_id = p_business_id;

  v_final_deal := coalesce(v_lead.final_deal_value, v_lead.quoted_amount, v_lead.estimated_value, 0);
  v_outstanding := greatest(v_final_deal - greatest(v_gross_collected - v_refunded, 0), 0);

  if v_final_deal > 0 and p_confirmed_amount > v_outstanding + 0.01 then
    raise exception 'Approved amount (%) exceeds remaining balance (%)', p_confirmed_amount, v_outstanding;
  end if;

  -- Create verified payment ledger entry
  v_payment_status := case
    when v_final_deal > 0 and (p_confirmed_amount + 0.01 >= v_outstanding) then 'paid'
    else 'partially_paid'
  end;

  insert into public.payments (
    business_id,
    lead_id,
    installment_id,
    amount,
    payment_method,
    payment_date,
    transaction_reference,
    status,
    notes,
    created_by
  ) values (
    p_business_id,
    v_lead.id,
    v_req.installment_id,
    p_confirmed_amount,
    p_payment_method,
    now(),
    v_tx_ref,
    v_payment_status,
    coalesce(p_notes, 'Approved from customer Telegram payment proof'),
    p_reviewer_id
  )
  returning id into v_payment_id;

  -- Allocate across installments without double counting
  v_remaining_alloc := p_confirmed_amount;
  for v_inst in
    select *
    from public.payment_installments
    where lead_id = v_lead.id and business_id = p_business_id
    order by (case when id = v_req.installment_id then 0 else 1 end), installment_number asc
    for update
  loop
    exit when v_remaining_alloc <= 0;
    v_unpaid := greatest(v_inst.amount_due - v_inst.amount_paid, 0);
    if v_unpaid <= 0 then
      continue;
    end if;

    v_applied := least(v_unpaid, v_remaining_alloc);
    v_new_paid := v_inst.amount_paid + v_applied;
    v_inst_status := case when v_new_paid >= v_inst.amount_due - 0.01 then 'paid' else 'partially_paid' end;

    update public.payment_installments
    set
      amount_paid = v_new_paid,
      status = v_inst_status,
      paid_at = case when v_inst_status = 'paid' then now() else paid_at end
    where id = v_inst.id;

    v_remaining_alloc := v_remaining_alloc - v_applied;
  end loop;

  -- Update lead payment_status
  update public.leads
  set payment_status = case
    when v_final_deal > 0 and (greatest(v_outstanding - p_confirmed_amount, 0) <= 0.01) then 'paid'
    else 'partially_paid'
  end
  where id = v_lead.id;

  -- Mark verification request approved
  update public.payment_verification_requests
  set
    status = 'approved',
    claimed_amount = p_confirmed_amount,
    payment_method = p_payment_method,
    transaction_reference = v_tx_ref,
    reviewed_by = p_reviewer_id,
    reviewed_at = now(),
    notes = coalesce(p_notes, v_req.notes)
  where id = p_request_id;

  -- Audit logs
  if v_req.claimed_amount is not null and abs(v_req.claimed_amount - p_confirmed_amount) > 0.01 then
    insert into public.payment_audit_logs (
      business_id, lead_id, verification_request_id, payment_id,
      event_type, actor_type, actor_id, details
    ) values (
      p_business_id, v_lead.id, p_request_id, v_payment_id,
      'amount_corrected', 'owner', p_reviewer_id::text,
      jsonb_build_object('claimed_amount', v_req.claimed_amount, 'confirmed_amount', p_confirmed_amount)
    );
  end if;

  insert into public.payment_audit_logs (
    business_id, lead_id, verification_request_id, payment_id,
    event_type, actor_type, actor_id, details
  ) values (
    p_business_id, v_lead.id, p_request_id, v_payment_id,
    'payment_approved', 'owner', p_reviewer_id::text,
    jsonb_build_object('amount', p_confirmed_amount, 'method', p_payment_method, 'utr', v_tx_ref)
  );

  insert into public.payment_audit_logs (
    business_id, lead_id, verification_request_id, payment_id,
    event_type, actor_type, actor_id, details
  ) values (
    p_business_id, v_lead.id, p_request_id, v_payment_id,
    'payment_record_created', 'system', p_reviewer_id::text,
    jsonb_build_object('amount', p_confirmed_amount, 'remaining_balance', greatest(v_outstanding - p_confirmed_amount, 0))
  );

  return jsonb_build_object(
    'payment_id', v_payment_id,
    'lead_id', v_lead.id,
    'confirmed_amount', p_confirmed_amount,
    'remaining_balance', greatest(v_outstanding - p_confirmed_amount, 0)
  );
end;
$$;
