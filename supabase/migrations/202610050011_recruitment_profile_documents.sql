alter table public.recruitment_candidate_profiles
add column if not exists weekend_availability text;

alter table public.recruitment_whatsapp_sessions
drop constraint if exists recruitment_whatsapp_session_step_check;

alter table public.recruitment_whatsapp_sessions
add constraint recruitment_whatsapp_session_step_check check (step in (
  'menu', 'job_selection', 'first_name', 'last_name', 'identification',
  'email', 'province', 'canton', 'district', 'preferred_schedule',
  'transportation', 'driver_license', 'weekend_availability',
  'experience_summary', 'availability', 'complete'
));

create table public.recruitment_document_requirements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  application_id uuid not null,
  document_kind text not null,
  label text not null,
  position integer not null,
  required boolean not null default true,
  status text not null default 'pending',
  requested_at timestamptz not null default now(),
  received_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recruitment_document_requirement_application_fkey
    foreign key (application_id, company_id)
    references public.recruitment_job_applications(id, company_id) on delete cascade,
  constraint recruitment_document_requirement_key
    unique (company_id, application_id, document_kind),
  constraint recruitment_document_requirement_kind_check check (document_kind in (
    'identity_front', 'identity_back', 'criminal_record', 'resume'
  )),
  constraint recruitment_document_requirement_status_check
    check (status in ('pending', 'received', 'waived')),
  constraint recruitment_document_requirement_position_check check (position > 0)
);

create table public.recruitment_candidate_documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  application_id uuid not null,
  candidate_id uuid not null,
  requirement_id uuid not null references public.recruitment_document_requirements(id) on delete restrict,
  file_name text not null,
  storage_path text not null unique,
  mime_type text not null,
  size_bytes bigint not null,
  source text not null default 'whatsapp',
  whatsapp_message_id text unique,
  created_at timestamptz not null default now(),
  constraint recruitment_candidate_document_application_fkey
    foreign key (application_id, company_id)
    references public.recruitment_job_applications(id, company_id) on delete cascade,
  constraint recruitment_candidate_document_candidate_fkey
    foreign key (candidate_id, company_id)
    references public.recruitment_candidate_profiles(id, company_id) on delete cascade,
  constraint recruitment_candidate_document_source_check check (source in ('manual', 'whatsapp')),
  constraint recruitment_candidate_document_mime_check check (mime_type in (
    'application/pdf', 'image/jpeg', 'image/png', 'image/webp'
  )),
  constraint recruitment_candidate_document_size_check check (size_bytes > 0 and size_bytes <= 10485760)
);

create index recruitment_document_requirement_application_idx
  on public.recruitment_document_requirements (company_id, application_id, position);
create index recruitment_candidate_document_application_idx
  on public.recruitment_candidate_documents (company_id, application_id, created_at);

alter table public.recruitment_document_requirements enable row level security;
alter table public.recruitment_candidate_documents enable row level security;
grant select, insert, update on public.recruitment_document_requirements to authenticated;
grant select, insert on public.recruitment_candidate_documents to authenticated;
grant select, insert, update on public.recruitment_document_requirements to service_role;
grant select, insert, update on public.recruitment_candidate_documents to service_role;

create policy "members read recruitment document requirements"
on public.recruitment_document_requirements for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());
create policy "recruiters manage recruitment document requirements"
on public.recruitment_document_requirements for all to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));
create policy "members read recruitment candidate documents"
on public.recruitment_candidate_documents for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());
create policy "recruiters create recruitment candidate documents"
on public.recruitment_candidate_documents for insert to authenticated
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'recruitment-documents', 'recruitment-documents', false, 10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "members read recruitment document objects"
on storage.objects for select to authenticated
using (
  bucket_id = 'recruitment-documents'
  and public.is_active_company_member(((storage.foldername(name))[1])::uuid)
);

create or replace function public.create_recruitment_whatsapp_application_v2(
  target_company_id uuid,
  target_contact_id uuid,
  target_conversation_id uuid,
  target_job_id uuid,
  target_first_name text,
  target_last_name text default null,
  target_identification text default null,
  target_phone text default null,
  target_email text default null,
  target_province text default null,
  target_canton text default null,
  target_district text default null,
  target_preferred_schedule text default null,
  target_transportation text default null,
  target_driver_license text default null,
  target_weekend_availability text default null,
  target_experience_summary text default null,
  target_availability text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_application_id uuid;
begin
  v_application_id := public.create_recruitment_whatsapp_application(
    target_company_id, target_contact_id, target_conversation_id, target_job_id,
    target_first_name, target_last_name, target_identification, target_phone,
    target_email, target_province, target_experience_summary, target_availability
  );

  update public.recruitment_candidate_profiles as candidate
  set canton = nullif(trim(target_canton), ''),
      district = nullif(trim(target_district), ''),
      preferred_schedule = nullif(trim(target_preferred_schedule), ''),
      transportation = nullif(trim(target_transportation), ''),
      driver_license = nullif(trim(target_driver_license), ''),
      weekend_availability = nullif(trim(target_weekend_availability), ''),
      profile_completion_percentage = greatest(candidate.profile_completion_percentage, 95),
      updated_at = now()
  where candidate.company_id = target_company_id
    and candidate.id = (
      select application.candidate_id
      from public.recruitment_job_applications as application
      where application.id = v_application_id and application.company_id = target_company_id
    );

  return v_application_id;
end;
$$;

revoke all on function public.create_recruitment_whatsapp_application_v2(
  uuid, uuid, uuid, uuid, text, text, text, text, text, text, text, text, text, text, text, text, text, text
) from public, anon, authenticated;
grant execute on function public.create_recruitment_whatsapp_application_v2(
  uuid, uuid, uuid, uuid, text, text, text, text, text, text, text, text, text, text, text, text, text, text
) to service_role;

create or replace function public.request_recruitment_documents(
  target_company_id uuid,
  target_application_id uuid
)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  inserted_count integer;
begin
  if not public.has_company_role(target_company_id, array['owner', 'admin', 'manager']::text[]) then
    raise exception 'not_authorized';
  end if;
  if not exists (
    select 1 from public.recruitment_job_applications
    where id = target_application_id and company_id = target_company_id
  ) then raise exception 'application_not_found'; end if;

  insert into public.recruitment_document_requirements (
    company_id, application_id, document_kind, label, position
  ) values
    (target_company_id, target_application_id, 'identity_front', 'Cédula por delante', 10),
    (target_company_id, target_application_id, 'identity_back', 'Cédula por detrás', 20),
    (target_company_id, target_application_id, 'criminal_record', 'Hoja de delincuencia vigente', 30),
    (target_company_id, target_application_id, 'resume', 'Currículum', 40)
  on conflict (company_id, application_id, document_kind) do nothing;
  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

revoke all on function public.request_recruitment_documents(uuid, uuid) from public;
grant execute on function public.request_recruitment_documents(uuid, uuid) to authenticated;