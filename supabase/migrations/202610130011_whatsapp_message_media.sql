alter table public.messages
  add column if not exists media_id text,
  add column if not exists media_mime_type text,
  add column if not exists media_filename text;

create index if not exists messages_company_media_idx
  on public.messages (company_id, id)
  where media_id is not null;
