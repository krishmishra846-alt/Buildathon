-- LeadPulse AI — Payment Method Correction RPC & Audit Event Type

alter table public.payment_audit_logs
  drop constraint if exists payment_audit_logs_event_type_check;

alter table public.payment_audit_logs
  add constraint payment_audit_logs_event_type_check
  check (
    event_type in (
      'submission_created',
      'evidence_uploaded',
      'payment_approved',
      'payment_rejected',
      'amount_corrected',
      'payment_record_created',
      'payment_method_corrected'
    )
  );

create or replace function public.correct_payment_method(
  p_payment_id uuid,
  p_business_id uuid,
  p_owner_id uuid,
  p_new_method text,
  p_clear_tx_ref boolean default false,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_payment public.payments%rowtype;
  v_owner_check uuid;
  v_new_tx_ref text;
begin
  if p_new_method not in ('Cash', 'UPI', 'Bank transfer', 'Card', 'Other') then
    raise exception 'Invalid payment method: %', p_new_method;
  end if;

  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'Correction reason is required';
  end if;

  select owner_id into v_owner_check
  from public.businesses
  where id = p_business_id;

  if v_owner_check is null or v_owner_check <> p_owner_id then
    raise exception 'Unauthorized: business ownership verification failed';
  end if;

  select * into v_payment
  from public.payments
  where id = p_payment_id and business_id = p_business_id
  for update;

  if not found then
    raise exception 'Payment record not found';
  end if;

  if v_payment.payment_method = p_new_method and (not p_clear_tx_ref or v_payment.transaction_reference is null) then
    raise exception 'Payment method is already %', p_new_method;
  end if;

  v_new_tx_ref := case when p_clear_tx_ref then null else v_payment.transaction_reference end;

  update public.payments
  set
    payment_method = p_new_method,
    transaction_reference = v_new_tx_ref
  where id = p_payment_id and business_id = p_business_id;

  insert into public.payment_audit_logs (
    business_id,
    lead_id,
    payment_id,
    event_type,
    actor_type,
    actor_id,
    details
  ) values (
    p_business_id,
    v_payment.lead_id,
    p_payment_id,
    'payment_method_corrected',
    'owner',
    p_owner_id::text,
    jsonb_build_object(
      'payment_id', p_payment_id,
      'old_payment_method', v_payment.payment_method,
      'new_payment_method', p_new_method,
      'original_transaction_reference', v_payment.transaction_reference,
      'transaction_reference_cleared', p_clear_tx_ref,
      'correction_reason', btrim(p_reason),
      'owner_id', p_owner_id::text,
      'timestamp', now()
    )
  );

  return jsonb_build_object(
    'payment_id', p_payment_id,
    'old_method', v_payment.payment_method,
    'new_method', p_new_method,
    'original_transaction_reference', v_payment.transaction_reference
  );
end;
$$;
