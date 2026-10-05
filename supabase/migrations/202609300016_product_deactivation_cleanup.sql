update public.company_products as assignment
set status = 'paused'
from public.products as product
where product.id = assignment.product_id
  and product.active = false
  and assignment.status = 'active';

create or replace function public.update_product_status(
  target_product_id uuid,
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
  paused_subscription_count integer := 0;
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

  select product.active
  into previous_active
  from public.products as product
  where product.id = target_product_id
  for update;

  if not found then
    raise exception 'product_not_found';
  end if;
  if previous_active = target_active then
    return;
  end if;

  if target_active = false then
    update public.company_products
    set status = 'paused'
    where product_id = target_product_id
      and status = 'active';
    get diagnostics paused_subscription_count = row_count;
  end if;

  update public.products
  set active = target_active
  where id = target_product_id;

  perform public.record_audit_event(
    actor_company_id,
    'product.status_updated',
    'product',
    target_product_id,
    jsonb_build_object(
      'previous_active', previous_active,
      'active', target_active,
      'paused_subscriptions', paused_subscription_count
    )
  );
end;
$$;

revoke all on function public.update_product_status(uuid, boolean) from public, anon;
grant execute on function public.update_product_status(uuid, boolean) to authenticated;