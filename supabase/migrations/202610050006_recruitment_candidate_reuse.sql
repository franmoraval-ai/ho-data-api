create or replace function public.create_recruitment_candidate_application(
  target_company_id uuid,
  target_job_id uuid,
  target_first_name text,
  target_last_name text default null,
  target_identification text default null,
  target_phone text default null,
  target_email text default null,
  target_province text default null,
  target_experience_summary text default null,
  target_availability text default null,
  target_source text default 'manual'
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  created_candidate_id uuid;
  created_application_id uuid;
  initial_stage_id uuid;
  completion integer := 20;
begin
  if not public.has_company_role(target_company_id, array['owner', 'admin', 'manager']::text[]) then
    raise exception 'not_authorized';
  end if;
  if nullif(trim(target_first_name), '') is null then raise exception 'first_name_required'; end if;
  if target_source not in ('manual', 'whatsapp', 'form', 'referral', 'import') then raise exception 'invalid_source'; end if;
  if not exists (
    select 1 from public.recruitment_job_openings as job
    where job.id = target_job_id and job.company_id = target_company_id
      and job.status in ('draft', 'published', 'paused')
  ) then raise exception 'job_not_found'; end if;

  select stage.id into initial_stage_id
  from public.recruitment_stage_definitions as stage
  where stage.company_id = target_company_id and stage.stage_key = 'new' and stage.active = true;
  if initial_stage_id is null then raise exception 'initial_stage_not_found'; end if;

  completion := least(100, completion
    + case when nullif(trim(target_last_name), '') is not null then 10 else 0 end
    + case when nullif(trim(target_identification), '') is not null then 15 else 0 end
    + case when nullif(trim(target_phone), '') is not null then 15 else 0 end
    + case when nullif(trim(target_email), '') is not null then 10 else 0 end
    + case when nullif(trim(target_province), '') is not null then 10 else 0 end
    + case when nullif(trim(target_experience_summary), '') is not null then 10 else 0 end
    + case when nullif(trim(target_availability), '') is not null then 10 else 0 end);

  if nullif(trim(target_identification), '') is not null then
    select candidate.id into created_candidate_id
    from public.recruitment_candidate_profiles as candidate
    where candidate.company_id = target_company_id
      and candidate.identification = trim(target_identification)
    for update;
  end if;

  if created_candidate_id is null then
    insert into public.recruitment_candidate_profiles (
      company_id, first_name, last_name, identification, phone, email, province,
      experience_summary, availability, source, profile_completion_percentage
    ) values (
      target_company_id, trim(target_first_name), nullif(trim(target_last_name), ''),
      nullif(trim(target_identification), ''), nullif(trim(target_phone), ''),
      nullif(trim(target_email), ''), nullif(trim(target_province), ''),
      nullif(trim(target_experience_summary), ''), nullif(trim(target_availability), ''),
      target_source, completion
    ) returning id into created_candidate_id;
  else
    update public.recruitment_candidate_profiles
    set first_name = trim(target_first_name),
        last_name = coalesce(nullif(trim(target_last_name), ''), last_name),
        phone = coalesce(nullif(trim(target_phone), ''), phone),
        email = coalesce(nullif(trim(target_email), ''), email),
        province = coalesce(nullif(trim(target_province), ''), province),
        experience_summary = coalesce(nullif(trim(target_experience_summary), ''), experience_summary),
        availability = coalesce(nullif(trim(target_availability), ''), availability),
        profile_completion_percentage = greatest(profile_completion_percentage, completion),
        status = case when status = 'archived' then 'active' else status end,
        updated_at = now()
    where id = created_candidate_id and company_id = target_company_id;
  end if;

  insert into public.recruitment_job_applications (
    company_id, candidate_id, job_id, stage_id, application_source
  ) values (
    target_company_id, created_candidate_id, target_job_id, initial_stage_id, target_source
  ) returning id into created_application_id;

  insert into public.recruitment_application_stage_history (
    company_id, application_id, from_stage_id, to_stage_id, note, actor_id
  ) values (
    target_company_id, created_application_id, null, initial_stage_id,
    'Postulación creada', (select auth.uid())
  );

  return created_application_id;
end;
$$;

drop policy "recruiters update recruitment candidates" on public.recruitment_candidate_profiles;
create policy "recruiters update recruitment candidates" on public.recruitment_candidate_profiles for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (
  public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[])
  and (contact_id is null or exists (select 1 from public.contacts as contact where contact.id = contact_id and contact.company_id = company_id))
  and (whatsapp_conversation_id is null or exists (select 1 from public.conversations as conversation where conversation.id = whatsapp_conversation_id and conversation.company_id = company_id))
);