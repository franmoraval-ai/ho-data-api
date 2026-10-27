-- Permite al equipo interno completar el alta asignando el primer propietario.
create or replace function public.assign_initial_company_owner(
  target_company_id uuid,
  target_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  operator_company_id uuid;
  target_is_internal boolean;
begin
  select membership.company_id
  into operator_company_id
  from public.company_members as membership
  inner join public.companies as company on company.id = membership.company_id
  where membership.user_id = (select auth.uid())
    and membership.active = true
    and membership.role::text in ('owner', 'admin', 'manager')
    and company.is_internal = true
  limit 1;

  select company.is_internal
  into target_is_internal
  from public.companies as company
  where company.id = target_company_id;

  if operator_company_id is null or target_is_internal is null or target_is_internal then
    raise exception 'not_authorized';
  end if;
  if exists (
    select 1 from public.company_members as membership
    where membership.company_id = target_company_id and membership.active = true
  ) then
    raise exception 'company_already_has_members';
  end if;
  if not exists (select 1 from auth.users as auth_user where auth_user.id = target_user_id) then
    raise exception 'invalid_user';
  end if;
  if exists (
    select 1 from public.company_members as membership
    where membership.user_id = target_user_id
      and membership.company_id <> target_company_id
      and membership.active = true
  ) then
    raise exception 'user_already_assigned';
  end if;

  insert into public.company_members (company_id, user_id, role, active)
  values (target_company_id, target_user_id, 'owner', true);

  perform public.record_audit_event(
    target_company_id,
    'company.initial_owner_assigned',
    'company_member',
    target_user_id,
    jsonb_build_object('role', 'owner', 'assigned_by_company_id', operator_company_id)
  );
end;
$$;

revoke all on function public.assign_initial_company_owner(uuid, uuid) from public, anon;
grant execute on function public.assign_initial_company_owner(uuid, uuid) to authenticated;
