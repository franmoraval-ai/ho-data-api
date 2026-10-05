create or replace function public.create_client_company_with_configuration(
  target_name text,
  target_contact_name text,
  target_contact_email text,
  target_contact_phone text,
  target_notes text,
  target_product_ids uuid[],
  target_module_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_company_id uuid;
  valid_product_count integer;
  valid_module_count integer;
begin
  new_company_id := public.create_client_company(
    target_name,
    target_contact_name,
    target_contact_email,
    target_contact_phone,
    target_notes
  );

  select count(*)
  into valid_product_count
  from public.products as product
  where product.active = true
    and product.id = any(coalesce(target_product_ids, '{}'::uuid[]));

  if valid_product_count <> cardinality(coalesce(target_product_ids, '{}'::uuid[])) then
    raise exception 'invalid_products';
  end if;

  select count(*)
  into valid_module_count
  from public.dashboard_modules as dashboard_module
  where dashboard_module.active = true
    and dashboard_module.id = any(coalesce(target_module_ids, '{}'::uuid[]));

  if valid_module_count <> cardinality(coalesce(target_module_ids, '{}'::uuid[])) then
    raise exception 'invalid_modules';
  end if;

  insert into public.company_products (company_id, product_id, status, started_at)
  select new_company_id, product.id, 'active', current_date
  from public.products as product
  where product.id = any(coalesce(target_product_ids, '{}'::uuid[]));

  insert into public.company_dashboard_modules (
    company_id,
    dashboard_module_id,
    enabled,
    position
  )
  select
    new_company_id,
    dashboard_module.id,
    true,
    array_position(target_module_ids, dashboard_module.id) - 1
  from public.dashboard_modules as dashboard_module
  where dashboard_module.id = any(coalesce(target_module_ids, '{}'::uuid[]));

  return new_company_id;
end;
$$;

revoke all on function public.create_client_company_with_configuration(
  text, text, text, text, text, uuid[], uuid[]
) from public, anon;

grant execute on function public.create_client_company_with_configuration(
  text, text, text, text, text, uuid[], uuid[]
) to authenticated;