insert into public.products (
  name,
  slug,
  description,
  active
)
values (
  'Safety Lite',
  'safety-lite',
  'Piloto de seguridad ocupacional con NFC, listas de control, inspecciones, expedientes y capacitaciones.',
  true
)
on conflict (slug) do update
set
  name = excluded.name,
  description = excluded.description,
  active = true;

insert into public.dashboard_modules (
  name,
  slug,
  description,
  icon,
  route,
  active
)
values
  (
    'Puntos NFC',
    'puntos-nfc',
    'Puntos de inspeccion con URL para etiquetas NFC o codigos QR.',
    'RadioTower',
    '/modules/puntos-nfc',
    true
  ),
  (
    'Listas de control',
    'listas-control',
    'Catalogo de listas y preguntas para inspecciones de campo.',
    'Workflow',
    '/modules/listas-control',
    true
  ),
  (
    'Inspecciones',
    'inspecciones',
    'Registro operativo e historial de inspecciones ejecutadas.',
    'FolderKanban',
    '/modules/inspecciones',
    true
  ),
  (
    'Capacitaciones',
    'capacitaciones',
    'Planificacion de sesiones y control de asistencia por colaborador.',
    'CalendarDays',
    '/modules/capacitaciones',
    true
  )
on conflict (slug) do update
set
  name = excluded.name,
  description = excluded.description,
  icon = excluded.icon,
  route = excluded.route,
  active = true;

insert into public.industry_template_products (template_id, product_id, position)
select template.id, product.id, mapping.position
from (values
  ('safety-lite', 0),
  ('integraciones', 1)
) as mapping(product_slug, position)
join public.industry_templates as template on template.slug = 'safety-lite'
join public.products as product on product.slug = mapping.product_slug
on conflict (template_id, product_id) do update
set position = excluded.position;

insert into public.industry_template_modules (template_id, dashboard_module_id, position, config)
select template.id, module.id, mapping.position, '{}'::jsonb
from (values
  ('listas-control', 0),
  ('puntos-nfc', 1),
  ('inspecciones', 2),
  ('capacitaciones', 3)
) as mapping(module_slug, position)
join public.industry_templates as template on template.slug = 'safety-lite'
join public.dashboard_modules as module on module.slug = mapping.module_slug
on conflict (template_id, dashboard_module_id) do update
set
  position = excluded.position,
  config = excluded.config;
