create or replace function public.delete_recruitment_job(
  target_company_id uuid,
  target_job_id uuid
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_company_role(target_company_id, array['owner', 'admin', 'manager']::text[]) then
    raise exception 'not_authorized';
  end if;
  if not exists (
    select 1 from public.recruitment_job_openings
    where id = target_job_id and company_id = target_company_id
  ) then raise exception 'job_not_found'; end if;
  if exists (
    select 1
    from public.employee_profiles as employee
    join public.recruitment_job_applications as application
      on application.id = employee.application_id
      and application.company_id = employee.company_id
    where application.job_id = target_job_id
      and application.company_id = target_company_id
  ) then raise exception 'job_has_employee'; end if;

  delete from public.recruitment_job_openings
  where id = target_job_id and company_id = target_company_id;
end;
$$;

create or replace function public.delete_recruitment_candidate(
  target_company_id uuid,
  target_candidate_id uuid
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_company_role(target_company_id, array['owner', 'admin', 'manager']::text[]) then
    raise exception 'not_authorized';
  end if;
  if not exists (
    select 1 from public.recruitment_candidate_profiles
    where id = target_candidate_id and company_id = target_company_id
  ) then raise exception 'candidate_not_found'; end if;
  if exists (
    select 1 from public.employee_profiles
    where candidate_id = target_candidate_id and company_id = target_company_id
  ) then raise exception 'candidate_is_employee'; end if;

  delete from public.recruitment_candidate_profiles
  where id = target_candidate_id and company_id = target_company_id;
end;
$$;

revoke all on function public.delete_recruitment_job(uuid, uuid) from public;
revoke all on function public.delete_recruitment_candidate(uuid, uuid) from public;
grant execute on function public.delete_recruitment_job(uuid, uuid) to authenticated;
grant execute on function public.delete_recruitment_candidate(uuid, uuid) to authenticated;