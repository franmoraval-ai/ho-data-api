create or replace function public.create_recruitment_whatsapp_application(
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
  target_experience_summary text default null,
  target_availability text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_candidate_id uuid;
  v_application_id uuid;
  v_initial_stage_id uuid;
  v_completion integer := 35;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target_conversation_id::text, 0));
  if nullif(trim(target_first_name), '') is null then raise exception 'first_name_required'; end if;
  if not exists (
    select 1 from public.conversations as conversation
    where conversation.id = target_conversation_id
      and conversation.company_id = target_company_id
      and conversation.contact_id = target_contact_id
  ) then raise exception 'conversation_not_found'; end if;
  if not exists (
    select 1 from public.recruitment_job_openings as job
    where job.id = target_job_id and job.company_id = target_company_id
      and job.status = 'published'
      and (job.closes_at is null or job.closes_at >= now())
  ) then raise exception 'job_not_available'; end if;

  select stage.id into v_initial_stage_id
  from public.recruitment_stage_definitions as stage
  where stage.company_id = target_company_id and stage.stage_key = 'new' and stage.active = true;
  if v_initial_stage_id is null then raise exception 'initial_stage_not_found'; end if;

  v_completion := least(100, v_completion
    + case when nullif(trim(target_last_name), '') is not null then 10 else 0 end
    + case when nullif(trim(target_identification), '') is not null then 15 else 0 end
    + case when nullif(trim(target_email), '') is not null then 10 else 0 end
    + case when nullif(trim(target_province), '') is not null then 10 else 0 end
    + case when nullif(trim(target_experience_summary), '') is not null then 10 else 0 end
    + case when nullif(trim(target_availability), '') is not null then 10 else 0 end);

  select candidate.id into v_candidate_id
  from public.recruitment_candidate_profiles as candidate
  where candidate.company_id = target_company_id
    and (
      candidate.contact_id = target_contact_id
      or (nullif(trim(target_identification), '') is not null and candidate.identification = trim(target_identification))
    )
  order by (candidate.contact_id = target_contact_id) desc
  limit 1
  for update;

  if v_candidate_id is null then
    insert into public.recruitment_candidate_profiles (
      company_id, contact_id, whatsapp_conversation_id, first_name, last_name,
      identification, phone, email, province, experience_summary, availability,
      source, profile_completion_percentage
    ) values (
      target_company_id, target_contact_id, target_conversation_id, trim(target_first_name),
      nullif(trim(target_last_name), ''), nullif(trim(target_identification), ''),
      nullif(trim(target_phone), ''), nullif(trim(target_email), ''),
      nullif(trim(target_province), ''), nullif(trim(target_experience_summary), ''),
      nullif(trim(target_availability), ''), 'whatsapp', v_completion
    ) returning id into v_candidate_id;
  else
    update public.recruitment_candidate_profiles
    set contact_id = target_contact_id,
        whatsapp_conversation_id = target_conversation_id,
        first_name = trim(target_first_name),
        last_name = coalesce(nullif(trim(target_last_name), ''), last_name),
        identification = coalesce(nullif(trim(target_identification), ''), identification),
        phone = coalesce(nullif(trim(target_phone), ''), phone),
        email = coalesce(nullif(trim(target_email), ''), email),
        province = coalesce(nullif(trim(target_province), ''), province),
        experience_summary = coalesce(nullif(trim(target_experience_summary), ''), experience_summary),
        availability = coalesce(nullif(trim(target_availability), ''), availability),
        source = 'whatsapp',
        status = case when status = 'archived' then 'active' else status end,
        profile_completion_percentage = greatest(profile_completion_percentage, v_completion),
        updated_at = now()
    where id = v_candidate_id and company_id = target_company_id;
  end if;

  select application.id into v_application_id
  from public.recruitment_job_applications as application
  where application.company_id = target_company_id
    and application.candidate_id = v_candidate_id
    and application.job_id = target_job_id;

  if v_application_id is null then
    insert into public.recruitment_job_applications (
      company_id, candidate_id, job_id, stage_id, application_source
    ) values (
      target_company_id, v_candidate_id, target_job_id, v_initial_stage_id, 'whatsapp'
    ) returning id into v_application_id;

    insert into public.recruitment_application_stage_history (
      company_id, application_id, from_stage_id, to_stage_id, note, actor_id
    ) values (
      target_company_id, v_application_id, null, v_initial_stage_id,
      'Postulación creada desde WhatsApp', null
    );
  end if;

  return v_application_id;
end;
$$;

revoke all on function public.create_recruitment_whatsapp_application(
  uuid, uuid, uuid, uuid, text, text, text, text, text, text, text, text
) from public, anon, authenticated;
grant execute on function public.create_recruitment_whatsapp_application(
  uuid, uuid, uuid, uuid, text, text, text, text, text, text, text, text
) to service_role;