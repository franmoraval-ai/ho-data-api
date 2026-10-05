insert into public.dashboard_modules (name, slug, description, icon, route, active)
values ('Expedientes', 'expedientes', 'Recepción documental, revisión humana y seguimiento de trámites.', 'FolderKanban', '/modules/expedientes', true)
on conflict (slug) do update
set name = excluded.name, description = excluded.description, icon = excluded.icon,
    route = excluded.route, active = excluded.active;

create table public.case_files (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete set null,
  conversation_id uuid references public.conversations(id) on delete set null,
  applicant_name text not null,
  applicant_phone text,
  process_type text not null,
  status text not null default 'new',
  priority text not null default 'normal',
  source text not null default 'manual',
  assigned_to uuid references auth.users(id) on delete set null,
  due_at timestamptz,
  submitted_at timestamptz,
  completed_at timestamptz,
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint case_files_status_check check (status in ('new', 'collecting', 'incomplete', 'ready_for_review', 'in_review', 'submitted', 'incident', 'completed', 'cancelled')),
  constraint case_files_priority_check check (priority in ('low', 'normal', 'high', 'urgent')),
  constraint case_files_source_check check (source in ('manual', 'whatsapp')),
  constraint case_files_metadata_check check (jsonb_typeof(metadata) = 'object')
);

create index case_files_company_queue_idx on public.case_files (company_id, status, priority, created_at);
create index case_files_contact_idx on public.case_files (contact_id, created_at desc);

create table public.case_requirements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  case_file_id uuid not null references public.case_files(id) on delete cascade,
  requirement_key text not null,
  label text not null,
  required boolean not null default true,
  status text not null default 'missing',
  review_note text,
  received_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint case_requirements_status_check check (status in ('missing', 'received', 'approved', 'rejected', 'not_applicable')),
  constraint case_requirements_position_check check (position >= 0),
  constraint case_requirements_company_key unique (company_id, case_file_id, requirement_key)
);

create index case_requirements_case_position_idx on public.case_requirements (case_file_id, position, created_at);

create table public.case_documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  case_file_id uuid not null references public.case_files(id) on delete cascade,
  requirement_id uuid references public.case_requirements(id) on delete set null,
  file_name text not null,
  storage_path text not null unique,
  mime_type text not null,
  size_bytes integer not null,
  source text not null default 'manual',
  whatsapp_message_id text,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint case_documents_mime_check check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  constraint case_documents_size_check check (size_bytes > 0 and size_bytes <= 10485760),
  constraint case_documents_source_check check (source in ('manual', 'whatsapp'))
);

create index case_documents_case_created_idx on public.case_documents (case_file_id, created_at desc);

create table public.case_status_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  case_file_id uuid not null references public.case_files(id) on delete cascade,
  from_status text,
  to_status text not null,
  note text,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index case_status_events_case_created_idx on public.case_status_events (case_file_id, created_at desc);

alter table public.case_files enable row level security;
alter table public.case_requirements enable row level security;
alter table public.case_documents enable row level security;
alter table public.case_status_events enable row level security;

grant select, insert, update on public.case_files to authenticated;
grant select, insert, update on public.case_requirements to authenticated;
grant select, insert, delete on public.case_documents to authenticated;
grant select, insert on public.case_status_events to authenticated;

create policy "members read company case files" on public.case_files for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());
create policy "operators create company case files" on public.case_files for insert to authenticated
with check (
  public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent']::text[])
  and (contact_id is null or exists (select 1 from public.contacts as contact where contact.id = contact_id and contact.company_id = company_id))
  and (conversation_id is null or exists (select 1 from public.conversations as conversation where conversation.id = conversation_id and conversation.company_id = company_id))
);
create policy "operators update company case files" on public.case_files for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent']::text[]))
with check (
  public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent']::text[])
  and (contact_id is null or exists (select 1 from public.contacts as contact where contact.id = contact_id and contact.company_id = company_id))
  and (conversation_id is null or exists (select 1 from public.conversations as conversation where conversation.id = conversation_id and conversation.company_id = company_id))
);

create policy "members read company case requirements" on public.case_requirements for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());
create policy "operators create company case requirements" on public.case_requirements for insert to authenticated
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent']::text[]) and exists (select 1 from public.case_files as case_file where case_file.id = case_file_id and case_file.company_id = company_id));
create policy "operators update company case requirements" on public.case_requirements for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent']::text[]))
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent']::text[]) and exists (select 1 from public.case_files as case_file where case_file.id = case_file_id and case_file.company_id = company_id));

create policy "operators read company case documents" on public.case_documents for select to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent']::text[]) or public.is_internal_operator());
create policy "operators create company case documents" on public.case_documents for insert to authenticated
with check (
  public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent']::text[])
  and exists (select 1 from public.case_files as case_file where case_file.id = case_file_id and case_file.company_id = company_id)
  and (requirement_id is null or exists (select 1 from public.case_requirements as requirement where requirement.id = requirement_id and requirement.case_file_id = case_file_id and requirement.company_id = company_id))
);
create policy "operators delete company case documents" on public.case_documents for delete to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent']::text[]));

create policy "members read company case status events" on public.case_status_events for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());
create policy "operators create company case status events" on public.case_status_events for insert to authenticated
with check (
  actor_id = (select auth.uid())
  and public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent']::text[])
  and exists (select 1 from public.case_files as case_file where case_file.id = case_file_id and case_file.company_id = company_id)
);

create or replace function public.change_case_file_status(target_company_id uuid, target_case_file_id uuid, target_status text, target_note text default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare previous_status text;
begin
  if target_status not in ('new', 'collecting', 'incomplete', 'ready_for_review', 'in_review', 'submitted', 'incident', 'completed', 'cancelled') then
    raise exception 'invalid_case_status';
  end if;
  select case_file.status into previous_status from public.case_files as case_file
  where case_file.id = target_case_file_id and case_file.company_id = target_company_id for update;
  if previous_status is null then raise exception 'case_file_not_found'; end if;
  update public.case_files
  set status = target_status,
      submitted_at = case when target_status = 'submitted' then coalesce(submitted_at, now()) else submitted_at end,
      completed_at = case when target_status = 'completed' then coalesce(completed_at, now()) else completed_at end,
      updated_at = now()
  where id = target_case_file_id and company_id = target_company_id;
  if previous_status <> target_status then
    insert into public.case_status_events (company_id, case_file_id, from_status, to_status, note, actor_id)
    values (target_company_id, target_case_file_id, previous_status, target_status, nullif(trim(target_note), ''), (select auth.uid()));
  end if;
end;
$$;

revoke all on function public.change_case_file_status(uuid, uuid, text, text) from public;
grant execute on function public.change_case_file_status(uuid, uuid, text, text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('case-documents', 'case-documents', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "operators read private case files" on storage.objects for select to authenticated
using (
  bucket_id = 'case-documents'
  and public.has_company_role(((storage.foldername(name))[1])::uuid, array['owner', 'admin', 'manager', 'agent']::text[])
  and exists (select 1 from public.case_files as case_file where case_file.company_id = ((storage.foldername(name))[1])::uuid and case_file.id = ((storage.foldername(name))[2])::uuid)
);
create policy "operators upload private case files" on storage.objects for insert to authenticated
with check (
  bucket_id = 'case-documents'
  and owner_id = (select auth.uid()::text)
  and public.has_company_role(((storage.foldername(name))[1])::uuid, array['owner', 'admin', 'manager', 'agent']::text[])
  and exists (select 1 from public.case_files as case_file where case_file.company_id = ((storage.foldername(name))[1])::uuid and case_file.id = ((storage.foldername(name))[2])::uuid)
);
create policy "operators delete private case files" on storage.objects for delete to authenticated
using (
  bucket_id = 'case-documents'
  and public.has_company_role(((storage.foldername(name))[1])::uuid, array['owner', 'admin', 'manager', 'agent']::text[])
  and exists (select 1 from public.case_files as case_file where case_file.company_id = ((storage.foldername(name))[1])::uuid and case_file.id = ((storage.foldername(name))[2])::uuid)
);