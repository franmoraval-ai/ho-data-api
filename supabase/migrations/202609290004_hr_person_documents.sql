create table public.hr_documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  person_id uuid not null references public.hr_people(id) on delete cascade,
  document_type text not null,
  file_name text not null,
  storage_path text not null unique,
  mime_type text not null,
  size_bytes integer not null,
  uploaded_by uuid not null,
  created_at timestamptz not null default now(),
  constraint hr_documents_type_check
    check (document_type in ('contract', 'identification', 'resume', 'certificate', 'other')),
  constraint hr_documents_mime_check
    check (mime_type in ('application/pdf', 'image/jpeg', 'image/png')),
  constraint hr_documents_size_check
    check (size_bytes > 0 and size_bytes <= 3145728)
);

create index hr_documents_person_created_idx
  on public.hr_documents (person_id, created_at desc);

alter table public.hr_documents enable row level security;

grant select, insert, delete on public.hr_documents to authenticated;

create policy "hr managers read company documents" on public.hr_documents
for select to authenticated
using (
  public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[])
);

create policy "hr managers create company documents" on public.hr_documents
for insert to authenticated
with check (
  uploaded_by = (select auth.uid())
  and public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[])
  and exists (
    select 1
    from public.hr_people as person
    where person.id = person_id
      and person.company_id = company_id
  )
);

create policy "hr managers delete company documents" on public.hr_documents
for delete to authenticated
using (
  public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[])
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'hr-documents',
  'hr-documents',
  false,
  3145728,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "hr managers read private files" on storage.objects
for select to authenticated
using (
  bucket_id = 'hr-documents'
  and public.has_company_role(
    ((storage.foldername(name))[1])::uuid,
    array['owner', 'admin', 'manager']::text[]
  )
  and exists (
    select 1
    from public.hr_people as person
    where person.company_id = ((storage.foldername(name))[1])::uuid
      and person.id = ((storage.foldername(name))[2])::uuid
  )
);

create policy "hr managers upload private files" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'hr-documents'
  and owner_id = (select auth.uid()::text)
  and public.has_company_role(
    ((storage.foldername(name))[1])::uuid,
    array['owner', 'admin', 'manager']::text[]
  )
  and exists (
    select 1
    from public.hr_people as person
    where person.company_id = ((storage.foldername(name))[1])::uuid
      and person.id = ((storage.foldername(name))[2])::uuid
  )
);

create policy "hr managers delete private files" on storage.objects
for delete to authenticated
using (
  bucket_id = 'hr-documents'
  and public.has_company_role(
    ((storage.foldername(name))[1])::uuid,
    array['owner', 'admin', 'manager']::text[]
  )
  and exists (
    select 1
    from public.hr_people as person
    where person.company_id = ((storage.foldername(name))[1])::uuid
      and person.id = ((storage.foldername(name))[2])::uuid
  )
);