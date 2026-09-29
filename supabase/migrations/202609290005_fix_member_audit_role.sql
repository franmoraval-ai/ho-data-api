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
  caller_member_role text;
  previous_member_role text;
  previous_member_active boolean;
  active_owner_count integer;
begin
  select membership.role::text
  into caller_member_role
  from public.company_members as membership
  where membership.company_id = target_company_id
    and membership.user_id = (select auth.uid())
    and membership.active = true
    and membership.role::text in ('owner', 'admin');

  select membership.role::text, membership.active
  into previous_member_role, previous_member_active
  from public.company_members as membership
  where membership.company_id = target_company_id
    and membership.user_id = target_user_id;

  if caller_member_role is null or previous_member_role is null then
    raise exception 'not_authorized';
  end if;
  if target_role not in ('owner', 'admin', 'manager', 'agent', 'viewer') then
    raise exception 'invalid_role';
  end if;
  if (previous_member_role = 'owner' or target_role = 'owner')
    and caller_member_role <> 'owner' then
    raise exception 'owner_required';
  end if;

  if previous_member_role = 'owner'
    and (target_role <> 'owner' or target_active = false) then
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

  perform public.record_audit_event(
    target_company_id,
    'company_member.access_updated',
    'company_member',
    target_user_id,
    jsonb_build_object(
      'before', jsonb_build_object(
        'role', previous_member_role,
        'active', previous_member_active
      ),
      'after', jsonb_build_object('role', target_role, 'active', target_active)
    )
  );
end;
$$;

revoke all on function public.update_company_member_access(uuid, uuid, text, boolean)
  from public;
grant execute on function public.update_company_member_access(uuid, uuid, text, boolean)
  to authenticated;