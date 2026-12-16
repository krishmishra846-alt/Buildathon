-- LeadPulse AI — Explicit Storage RLS Policies for Private Payment Buckets

-- Ensure private buckets remain private
update storage.buckets
set public = false
where id in ('payment-qr-codes', 'payment-evidence');

-- Business-isolated access on storage.objects (first path segment = business_id)
drop policy if exists "Owners can manage own payment QR objects" on storage.objects;
create policy "Owners can manage own payment QR objects"
  on storage.objects for all
  using (
    bucket_id = 'payment-qr-codes'
    and auth.uid() is not null
    and public.is_business_owner(((storage.foldername(name))[1])::uuid)
  )
  with check (
    bucket_id = 'payment-qr-codes'
    and auth.uid() is not null
    and public.is_business_owner(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "Owners can view own payment evidence objects" on storage.objects;
create policy "Owners can view own payment evidence objects"
  on storage.objects for select
  using (
    bucket_id = 'payment-evidence'
    and auth.uid() is not null
    and public.is_business_owner(((storage.foldername(name))[1])::uuid)
  );
