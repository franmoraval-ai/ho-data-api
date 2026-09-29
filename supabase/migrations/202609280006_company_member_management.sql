create or replace function public.add_company_member(
  target_company_id uuid,
  target_user_id uuid,
  target_role text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_role text;
begin
  select membership.role::text
  into caller_role
  from public.company_members as membership
  where membership.company_id = target_company_id
    and membership.user_id = (select auth.uid())
    and membership.active = true
    and membership.role::text in ('owner', 'admin');

  if caller_role is null then
    raise exception 'not_authorized';
  end if;
  if target_role not in ('owner', 'admin', 'manager', 'agent', 'viewer') then
    raise exception 'invalid_role';
  end if;
  if target_role = 'owner' and caller_role <> 'owner' then
    raise exception 'owner_required';
  end if;

  insert into public.company_members (company_id, user_id, role, active)
  values (target_company_id, target_user_id, target_role, true)
  on conflict (company_id, user_id)
  do update set role = excluded.role, active = true;
end;
$$;

create or replace function public.update_company_member_access(
  target_company_id uuid,
  target_user_id uuid,
  target_role text,
  target_active boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_role text;
  current_role text;
  active_owner_count integer;
begin
  select membership.role::text
  into caller_role
  from public.company_members as membership
  where membership.company_id = target_company_id
    and membership.user_id = (select auth.uid())
    and membership.active = true
    and membership.role::text in ('owner', 'admin');

  select membership.role::text
  into current_role
  from public.company_members as membership
  where membership.company_id = target_company_id
    and membership.user_id = target_user_id;

  if caller_role is null or current_role is null then
    raise exception 'not_authorized';
  end if;
  if target_role not in ('owner', 'admin', 'manager', 'agent', 'viewer') then
    raise exception 'invalid_role';
  end if;
  if (current_role = 'owner' or target_role = 'owner') and caller_role <> 'owner' then
    raise exception 'owner_required';
  end if;

  if current_role = 'owner' and (target_role <> 'owner' or target_active = false) then
    select count(*)
    into active_owner_count
    from public.company_members as membership
    where membership.company_id = target_company_id
      and membership.role::text = 'owner'
      and membership.active = true;

    if active_owner_count <= 1 then
      raise exception 'last_owner_required';
    end if;
  end if;

  update public.company_members
  set role = target_role, active = target_active
  where company_id = target_company_id
    and user_id = target_user_id;
end;
$$;

revoke all on function public.add_company_member(uuid, uuid, text) from public;
revoke all on function public.update_company_member_access(uuid, uuid, text, boolean) from public;
grant execute on function public.add_company_member(uuid, uuid, text) to authenticated;
grant execute on function public.update_company_member_access(uuid, uuid, text, boolean) to authenticated;