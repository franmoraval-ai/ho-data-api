alter table public.recruitment_job_applications
  add column if not exists assigned_to uuid references auth.users(id) on delete set null;

create index if not exists recruitment_application_assigned_to_idx
  on public.recruitment_job_applications(company_id, assigned_to)
  where assigned_to is not null;

create or replace function public.assign_recruitment_application(
  target_company_id uuid,
  target_application_id uuid,
  target_assignee_id uuid default null
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_company_role(target_company_id, array['owner', 'admin', 'manager']::text[]) then
    raise exception 'not_authorized';
  end if;
  if target_assignee_id is not null and not exists (
    select 1 from public.company_members
    where company_id = target_company_id and user_id = target_assignee_id and active = true
  ) then raise exception 'invalid_assignee'; end if;
  update public.recruitment_job_applications set assigned_to = target_assignee_id, updated_at = now()
  where id = target_application_id and company_id = target_company_id;
  if not found then raise exception 'application_not_found'; end if;
end;
$$;
revoke all on function public.assign_recruitment_application(uuid, uuid, uuid) from public, anon;
grant execute on function public.assign_recruitment_application(uuid, uuid, uuid) to authenticated;

drop function if exists public.get_company_member_directory(uuid);
create function public.get_company_member_directory(target_company_id uuid)
returns table (user_id uuid, email text, display_name text, role text, active boolean, email_confirmed boolean)
language sql stable security definer set search_path = '' as $$
  select membership.user_id, auth_user.email::text,
    nullif(trim(auth_user.raw_user_meta_data ->> 'full_name'), '') as display_name,
    membership.role::text, membership.active, auth_user.email_confirmed_at is not null
  from public.company_members as membership
  inner join auth.users as auth_user on auth_user.id = membership.user_id
  where membership.company_id = target_company_id
    and public.has_company_role(target_company_id, array['owner', 'admin', 'manager']::text[])
  order by membership.active desc, auth_user.email;
$$;
