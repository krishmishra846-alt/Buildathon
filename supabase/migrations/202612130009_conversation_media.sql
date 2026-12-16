-- LeadPulse AI — Private Storage Bucket for Telegram Conversation Voice/Audio Media

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'conversation-media',
  'conversation-media',
  false,
  15728640,
  array[
    'audio/ogg',
    'audio/opus',
    'audio/mpeg',
    'audio/mp3',
    'audio/mp4',
    'audio/m4a',
    'audio/x-m4a',
    'audio/wav',
    'audio/x-wav',
    'audio/webm',
    'audio/aac'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Owners can view own conversation media objects" on storage.objects;
create policy "Owners can view own conversation media objects"
  on storage.objects for select
  using (
    bucket_id = 'conversation-media'
    and auth.uid() is not null
    and public.is_business_owner(((storage.foldername(name))[1])::uuid)
  );
