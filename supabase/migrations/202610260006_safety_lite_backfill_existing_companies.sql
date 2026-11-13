with safety_template as (
  select id
  from public.industry_templates
  where slug = 'safety-lite'
  limit 1
), target_companies as (
  select installation.company_id
  from public.company_template_installations as installation
  join safety_template on safety_template.id = installation.template_id
  join public.companies as company on company.id = installation.company_id
  where company.is_internal = false
), required_products as (
  select assignment.product_id
  from public.industry_template_products as assignment
  join safety_template on safety_template.id = assignment.template_id
), required_modules as (
  select assignment.dashboard_module_id, assignment.position, assignment.config
  from public.industry_template_modules as assignment
  join safety_template on safety_template.id = assignment.template_id
)
insert into public.company_products (company_id, product_id, status, started_at)
select
  company.company_id,
  product.product_id,
  'active',
  current_date
from target_companies as company
cross join required_products as product
on conflict (company_id, product_id) do update
set
  status = 'active',
  started_at = coalesce(public.company_products.started_at, excluded.started_at);

with safety_template as (
  select id
  from public.industry_templates
  where slug = 'safety-lite'
  limit 1
), target_companies as (
  select installation.company_id
  from public.company_template_installations as installation
  join safety_template on safety_template.id = installation.template_id
  join public.companies as company on company.id = installation.company_id
  where company.is_internal = false
), required_modules as (
  select assignment.dashboard_module_id, assignment.position, assignment.config
  from public.industry_template_modules as assignment
  join safety_template on safety_template.id = assignment.template_id
)
insert into public.company_dashboard_modules (
  company_id,
  dashboard_module_id,
  enabled,
  position,
  config
)
select
  company.company_id,
  module.dashboard_module_id,
  true,
  module.position,
  module.config
from target_companies as company
cross join required_modules as module
on conflict (company_id, dashboard_module_id) do update
set
  enabled = true,
  position = excluded.position,
  config = excluded.config;
