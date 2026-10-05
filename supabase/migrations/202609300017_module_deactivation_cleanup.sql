update public.company_dashboard_modules as assignment
set enabled = false
from public.dashboard_modules as dashboard_module
where dashboard_module.id = assignment.dashboard_module_id
  and dashboard_module.active = false
  and assignment.enabled = true;

create or replace function public.update_dashboard_module_status(
  target_module_id uuid,
  target_active boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_company_id uuid;
  previous_active boolean;
  disabled_assignment_count integer := 0;
begin
  select membership.company_id
  into actor_company_id
  from public.company_members as membership
  join public.companies as company on company.id = membership.company_id
  where membership.user_id = (select auth.uid())
    and membership.active = true
    and membership.role::text in ('owner', 'admin', 'manager')
    and company.is_internal = true
  limit 1;

  if actor_company_id is null then
    raise exception 'not_authorized';
  end if;

  select dashboard_module.active
  into previous_active
  from public.dashboard_modules as dashboard_module
  where dashboard_module.id = target_module_id
  for update;

  if not found then
    raise exception 'module_not_found';
  end if;
  if previous_active = target_active then
    return;
  end if;

  if target_active = false then
    update public.company_dashboard_modules
    set enabled = false
    where dashboard_module_id = target_module_id
      and enabled = true;
    get diagnostics disabled_assignment_count = row_count;
  end if;

  update public.dashboard_modules
  set active = target_active
  where id = target_module_id;

  perform public.record_audit_event(
    actor_company_id,
    'dashboard_module.status_updated',
    'dashboard_module',
    target_module_id,
    jsonb_build_object(
      'previous_active', previous_active,
      'active', target_active,
      'disabled_assignments', disabled_assignment_count
    )
  );
end;
$$;

revoke all on function public.update_dashboard_module_status(uuid, boolean)
from public, anon;

grant execute on function public.update_dashboard_module_status(uuid, boolean)
to authenticated;