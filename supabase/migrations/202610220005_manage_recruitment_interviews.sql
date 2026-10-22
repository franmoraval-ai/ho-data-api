create or replace function public.manage_recruitment_interview(
  target_company_id uuid,
  target_application_id uuid,
  operation text,
  target_interview_id uuid default null,
  target_scheduled_at timestamptz default null,
  target_duration_minutes integer default 30,
  target_location text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  application_record public.recruitment_job_applications;
  interview_record public.recruitment_interviews;
  current_stage_key text;
  destination_stage_id uuid;
  result_id uuid;
begin
  if not public.has_company_role(target_company_id, array['owner', 'admin', 'manager']::text[]) then
    raise exception 'not_authorized';
  end if;
  if operation not in ('schedule', 'reschedule', 'cancel') then raise exception 'invalid_operation'; end if;
  select * into application_record from public.recruitment_job_applications
  where id = target_application_id and company_id = target_company_id for update;
  if application_record.id is null then raise exception 'application_not_found'; end if;
  select stage_key into current_stage_key from public.recruitment_stage_definitions
  where id = application_record.stage_id and company_id = target_company_id;
  if current_stage_key not in ('qualified', 'interview_pending', 'interview_scheduled') then
    raise exception 'invalid_interview_stage';
  end if;

  if operation <> 'cancel' then
    if target_scheduled_at is null or target_scheduled_at <= now() then raise exception 'invalid_interview_time'; end if;
    if target_duration_minutes is null or target_duration_minutes not between 10 and 480 then raise exception 'invalid_interview_duration'; end if;
  end if;

  if operation = 'schedule' then
    select * into interview_record from public.recruitment_interviews
    where company_id = target_company_id and application_id = target_application_id
      and status = 'scheduled' and scheduled_at > now()
    order by scheduled_at limit 1 for update;
    if interview_record.id is not null then
      if interview_record.scheduled_at = target_scheduled_at and interview_record.duration_minutes = target_duration_minutes
        and interview_record.location is not distinct from nullif(trim(target_location), '') then
        return interview_record.id;
      end if;
      raise exception 'interview_already_scheduled';
    end if;
    insert into public.recruitment_interviews (company_id, application_id, scheduled_at, duration_minutes, location, interviewer_id)
    values (target_company_id, target_application_id, target_scheduled_at, target_duration_minutes, nullif(trim(target_location), ''), auth.uid())
    returning id into result_id;
  else
    select * into interview_record from public.recruitment_interviews
    where id = target_interview_id and company_id = target_company_id and application_id = target_application_id
      and status = 'scheduled' and scheduled_at > now() for update;
    if interview_record.id is null then raise exception 'interview_not_available'; end if;
    result_id := interview_record.id;
    if operation = 'reschedule' then
      if exists (select 1 from public.recruitment_interviews where company_id = target_company_id
        and application_id = target_application_id and status = 'scheduled' and scheduled_at > now() and id <> result_id) then
        raise exception 'multiple_interviews_scheduled';
      end if;
      if interview_record.scheduled_at = target_scheduled_at and interview_record.duration_minutes = target_duration_minutes
        and interview_record.location is not distinct from nullif(trim(target_location), '') then
        return result_id;
      end if;
      update public.recruitment_interviews set status = 'cancelled', updated_at = now()
      where id = result_id and company_id = target_company_id;
      insert into public.recruitment_interviews (company_id, application_id, scheduled_at, duration_minutes, location, interviewer_id)
      values (target_company_id, target_application_id, target_scheduled_at, target_duration_minutes, nullif(trim(target_location), ''), auth.uid())
      returning id into result_id;
    else
      update public.recruitment_interviews set status = 'cancelled', updated_at = now()
      where id = result_id and company_id = target_company_id;
    end if;
  end if;

  if operation = 'cancel' and exists (select 1 from public.recruitment_interviews where company_id = target_company_id
    and application_id = target_application_id and status = 'scheduled' and scheduled_at > now()) then
    return result_id;
  end if;
  select id into destination_stage_id from public.recruitment_stage_definitions
  where company_id = target_company_id and active = true
    and stage_key = case when operation = 'cancel' then 'interview_pending' else 'interview_scheduled' end;
  if destination_stage_id is null then raise exception 'interview_stage_missing'; end if;
  if application_record.stage_id <> destination_stage_id then
    update public.recruitment_job_applications set stage_id = destination_stage_id, updated_at = now()
    where id = target_application_id and company_id = target_company_id;
    insert into public.recruitment_application_stage_history (company_id, application_id, from_stage_id, to_stage_id, note, actor_id)
    values (target_company_id, target_application_id, application_record.stage_id, destination_stage_id,
      case when operation = 'cancel' then 'Entrevista cancelada' else 'Entrevista programada' end, auth.uid());
  end if;
  return result_id;
end;
$$;
revoke all on function public.manage_recruitment_interview(uuid, uuid, text, uuid, timestamptz, integer, text) from public, anon;
grant execute on function public.manage_recruitment_interview(uuid, uuid, text, uuid, timestamptz, integer, text) to authenticated;
