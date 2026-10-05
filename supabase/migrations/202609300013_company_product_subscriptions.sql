create or replace function public.save_company_product_subscriptions(
  target_company_id uuid,
  target_subscriptions jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_company_id uuid;
  previous_subscriptions jsonb;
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
  if not exists (
    select 1 from public.companies
    where id = target_company_id and is_internal = false
  ) then
    raise exception 'company_not_found';
  end if;
  if coalesce(jsonb_typeof(target_subscriptions), 'null') <> 'array' then
    raise exception 'invalid_subscriptions';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(target_subscriptions) as subscription(
      product_id uuid,
      status text,
      started_at date,
      ends_at date
    )
    left join public.products as product on product.id = subscription.product_id
    where product.id is null
      or product.active = false
      or subscription.status not in ('active', 'paused', 'cancelled', 'expired')
      or (subscription.status = 'expired' and subscription.ends_at is null)
      or (subscription.ends_at is not null and subscription.started_at is not null and subscription.ends_at < subscription.started_at)
  ) then
    raise exception 'invalid_subscriptions';
  end if;

  if (
    select count(*) <> count(distinct subscription.product_id)
    from jsonb_to_recordset(target_subscriptions) as subscription(product_id uuid)
  ) then
    raise exception 'duplicate_products';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'product_id', assignment.product_id,
    'status', assignment.status,
    'started_at', assignment.started_at,
    'ends_at', assignment.ends_at
  )), '[]'::jsonb)
  into previous_subscriptions
  from public.company_products as assignment
  where assignment.company_id = target_company_id
    and assignment.product_id in (
      select subscription.product_id
      from jsonb_to_recordset(target_subscriptions) as subscription(product_id uuid)
    );

  insert into public.company_products (
    company_id,
    product_id,
    status,
    started_at,
    ends_at
  )
  select
    target_company_id,
    subscription.product_id,
    subscription.status,
    subscription.started_at,
    subscription.ends_at
  from jsonb_to_recordset(target_subscriptions) as subscription(
    product_id uuid,
    status text,
    started_at date,
    ends_at date
  )
  on conflict (company_id, product_id)
  do update set
    status = excluded.status,
    started_at = excluded.started_at,
    ends_at = excluded.ends_at;

  perform public.record_audit_event(
    target_company_id,
    'company_products.configured',
    'company',
    target_company_id,
    jsonb_build_object(
      'before', previous_subscriptions,
      'after', target_subscriptions,
      'operator_company_id', actor_company_id
    )
  );
end;
$$;

revoke all on function public.save_company_product_subscriptions(uuid, jsonb)
from public, anon;

grant execute on function public.save_company_product_subscriptions(uuid, jsonb)
to authenticated;