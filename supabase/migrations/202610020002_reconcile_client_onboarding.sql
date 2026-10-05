create or replace function public.create_client_company(
  target_name text,
  target_contact_name text default null,
  target_contact_email text default null,
  target_contact_phone text default null,
  target_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  operator_company_id uuid;
  new_company_id uuid;
  normalized_name text := trim(target_name);
  generated_slug text;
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

  if operator_company_id is null then
    raise exception 'not_authorized';
  end if;
  if char_length(normalized_name) not between 2 and 160 then
    raise exception 'invalid_name';
  end if;
  if target_contact_email is not null
    and char_length(trim(target_contact_email)) > 254 then
    raise exception 'invalid_email';
  end if;
  if target_contact_phone is not null
    and char_length(trim(target_contact_phone)) > 40 then
    raise exception 'invalid_phone';
  end if;
  if target_notes is not null and char_length(trim(target_notes)) > 4000 then
    raise exception 'invalid_notes';
  end if;

  generated_slug := coalesce(
    nullif(lower(regexp_replace(normalized_name, '[^a-zA-Z0-9]+', '-', 'g')), ''),
    'client'
  ) || '-' || substring(replace(gen_random_uuid()::text, '-', ''), 1, 8);

  insert into public.companies (
    name,
    slug,
    is_internal,
    lifecycle,
    status,
    service_status,
    commercial_status,
    primary_contact_name,
    primary_contact_email,
    primary_contact_phone,
    started_at,
    notes
  ) values (
    normalized_name,
    generated_slug,
    false,
    'customer',
    'active',
    'active',
    'active',
    nullif(trim(target_contact_name), ''),
    nullif(lower(trim(target_contact_email)), ''),
    nullif(trim(target_contact_phone), ''),
    current_date,
    nullif(trim(target_notes), '')
  )
  returning id into new_company_id;

  perform public.record_audit_event(
    operator_company_id,
    'company.created',
    'company',
    new_company_id,
    jsonb_build_object('name', normalized_name, 'lifecycle', 'customer')
  );

  return new_company_id;
end;
$$;

revoke all on function public.create_client_company(text, text, text, text, text)
from public;

grant execute on function public.create_client_company(text, text, text, text, text)
to authenticated;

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

  select count(*) into valid_product_count
  from public.products as product
  where product.active = true
    and product.id = any(coalesce(target_product_ids, '{}'::uuid[]));

  if valid_product_count <> cardinality(coalesce(target_product_ids, '{}'::uuid[])) then
    raise exception 'invalid_products';
  end if;

  select count(*) into valid_module_count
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

  insert into public.company_dashboard_modules (company_id, dashboard_module_id, enabled, position)
  select new_company_id, dashboard_module.id, true, array_position(target_module_ids, dashboard_module.id) - 1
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