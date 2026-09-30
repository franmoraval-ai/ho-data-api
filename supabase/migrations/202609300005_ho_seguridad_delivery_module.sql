insert into public.dashboard_modules (
  name,
  slug,
  description,
  icon,
  route,
  active
)
values (
  'Entregas WhatsApp',
  'entregas-whatsapp',
  'Estado de entrega de las notificaciones operativas.',
  'RadioTower',
  '/modules/whatsapp-deliveries',
  true
)
on conflict (slug) do update
set
  name = excluded.name,
  description = excluded.description,
  icon = excluded.icon,
  route = excluded.route,
  active = true;

insert into public.company_dashboard_modules (
  company_id,
  dashboard_module_id,
  enabled,
  position,
  config
)
select
  company.id,
  dashboard_module.id,
  true,
  0,
  '{}'::jsonb
from public.companies as company
cross join public.dashboard_modules as dashboard_module
where company.slug = 'ho-seguridad'
  and dashboard_module.slug = 'entregas-whatsapp'
on conflict (company_id, dashboard_module_id) do update
set enabled = true;

insert into public.company_products (
  company_id,
  product_id,
  status,
  started_at,
  config
)
select
  company.id,
  product.id,
  'active',
  current_date,
  '{}'::jsonb
from public.companies as company
cross join public.products as product
where company.slug = 'ho-seguridad'
  and product.slug = 'integraciones'
on conflict (company_id, product_id) do update
set
  status = 'active',
  ends_at = null;