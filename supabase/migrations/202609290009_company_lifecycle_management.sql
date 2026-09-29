create or replace function public.set_company_lifecycle(
  target_company_id uuid,
  target_lifecycle text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_lifecycle text;
  operator_company_id uuid;
begin
  if not public.is_internal_operator() then
    raise exception 'not_authorized';
  end if;

  if target_lifecycle not in ('customer', 'paused', 'churned') then
    raise exception 'invalid_lifecycle';
  end if;

  select membership.company_id
  into operator_company_id
  from public.company_members as membership
  inner join public.companies as company on company.id = membership.company_id
  where membership.user_id = (select auth.uid())
    and membership.active = true
    and membership.role::text in ('owner', 'admin', 'manager')
    and company.is_internal = true
  limit 1;

  select company.lifecycle
  into previous_lifecycle
  from public.companies as company
  where company.id = target_company_id
    and company.is_internal = false;

  if previous_lifecycle is null then
    raise exception 'company_not_found';
  end if;

  if previous_lifecycle <> target_lifecycle then
    update public.companies
    set lifecycle = target_lifecycle,
        service_status = case target_lifecycle
          when 'customer' then 'active'
          when 'paused' then 'paused'
          else 'inactive'
        end,
        commercial_status = case target_lifecycle
          when 'customer' then 'active'
          when 'paused' then 'paused'
          else 'churned'
        end
    where id = target_company_id
      and is_internal = false;

    perform public.record_audit_event(
      operator_company_id,
      'company.lifecycle_updated',
      'company',
      target_company_id,
      jsonb_build_object(
        'previous_lifecycle', previous_lifecycle,
        'lifecycle', target_lifecycle
      )
    );
  end if;
end;
$$;

revoke all on function public.set_company_lifecycle(uuid, text) from public;
grant execute on function public.set_company_lifecycle(uuid, text) to authenticated;