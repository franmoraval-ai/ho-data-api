begin;

alter table public.recruitment_candidate_documents
  alter column requirement_id drop not null,
  add column if not exists document_kind text,
  add column if not exists classification_status text not null default 'classified';

update public.recruitment_candidate_documents as document
set document_kind = requirement.document_kind,
    classification_status = 'classified'
from public.recruitment_document_requirements as requirement
where requirement.id = document.requirement_id
  and document.document_kind is null;

alter table public.recruitment_candidate_documents
  drop constraint if exists recruitment_candidate_document_kind_check,
  add constraint recruitment_candidate_document_kind_check check (
    document_kind is null or document_kind in ('identity_front', 'identity_back', 'criminal_record', 'resume')
  ),
  drop constraint if exists recruitment_candidate_document_classification_check,
  add constraint recruitment_candidate_document_classification_check check (
    classification_status in ('classified', 'unclassified')
    and (classification_status <> 'classified' or requirement_id is not null)
  );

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

  update public.recruitment_candidate_documents as document
  set requirement_id = requirement.id,
      classification_status = 'classified'
  from public.recruitment_document_requirements as requirement
  where document.company_id = target_company_id
    and document.application_id = target_application_id
    and document.classification_status = 'unclassified'
    and document.document_kind is not null
    and requirement.company_id = document.company_id
    and requirement.application_id = document.application_id
    and requirement.document_kind = document.document_kind;

  update public.recruitment_document_requirements as requirement
  set status = 'received', received_at = coalesce(requirement.received_at, now()), updated_at = now()
  where requirement.company_id = target_company_id
    and requirement.application_id = target_application_id
    and exists (
      select 1 from public.recruitment_candidate_documents as document
      where document.requirement_id = requirement.id
    );

  return inserted_count;
end;
$$;

create or replace function public.classify_recruitment_candidate_document(
  target_company_id uuid,
  target_document_id uuid,
  target_requirement_id uuid
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target_application_id uuid;
  previous_requirement_id uuid;
  target_kind text;
begin
  if not public.has_company_role(target_company_id, array['owner', 'admin', 'manager']::text[]) then
    raise exception 'not_authorized';
  end if;

  select application_id, requirement_id into target_application_id, previous_requirement_id
  from public.recruitment_candidate_documents
  where id = target_document_id and company_id = target_company_id
  for update;
  if target_application_id is null then raise exception 'document_not_found'; end if;

  select document_kind into target_kind
  from public.recruitment_document_requirements
  where id = target_requirement_id and company_id = target_company_id
    and application_id = target_application_id;
  if target_kind is null then raise exception 'requirement_not_found'; end if;

  update public.recruitment_candidate_documents
  set requirement_id = target_requirement_id,
      document_kind = target_kind,
      classification_status = 'classified'
  where id = target_document_id and company_id = target_company_id;

  update public.recruitment_document_requirements
  set status = 'received', received_at = coalesce(received_at, now()), updated_at = now()
  where id = target_requirement_id and company_id = target_company_id;

  if previous_requirement_id is not null and previous_requirement_id <> target_requirement_id and not exists (
    select 1 from public.recruitment_candidate_documents where requirement_id = previous_requirement_id
  ) then
    update public.recruitment_document_requirements
    set status = 'pending', received_at = null, updated_at = now()
    where id = previous_requirement_id and company_id = target_company_id;
  end if;
end;
$$;

revoke all on function public.classify_recruitment_candidate_document(uuid, uuid, uuid) from public;
grant execute on function public.classify_recruitment_candidate_document(uuid, uuid, uuid) to authenticated;

commit;
