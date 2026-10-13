create or replace function public.remove_company_member(
  target_company_id uuid,
  target_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_member_role text;
  target_member_role text;
  target_member_active boolean;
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
  into target_member_role, target_member_active
  from public.company_members as membership
  where membership.company_id = target_company_id
    and membership.user_id = target_user_id
  for update;

  if caller_member_role is null or target_member_role is null then
    raise exception 'not_authorized';
  end if;
  if target_user_id = (select auth.uid()) then
    raise exception 'self_removal_not_allowed';
  end if;
  if target_member_role = 'owner' and caller_member_role <> 'owner' then
    raise exception 'owner_required';
  end if;

  if target_member_role = 'owner' and target_member_active = true then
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

  delete from public.company_members
  where company_id = target_company_id
    and user_id = target_user_id;

  perform public.record_audit_event(
    target_company_id,
    'company_member.removed',
    'company_member',
    target_user_id,
    jsonb_build_object(
      'previous_role', target_member_role,
      'previous_active', target_member_active
    )
  );
end;
$$;

revoke all on function public.remove_company_member(uuid, uuid)
  from public, anon;
grant execute on function public.remove_company_member(uuid, uuid)
  to authenticated;
