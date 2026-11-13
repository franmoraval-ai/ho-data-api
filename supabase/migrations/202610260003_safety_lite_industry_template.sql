insert into public.industry_templates (
  name,
  slug,
  industry,
  description,
  assistant_name,
  assistant_area,
  system_prompt,
  welcome_message,
  fallback_message,
  config,
  active
)
values (
  'Safety Lite',
  'safety-lite',
  'Seguridad ocupacional',
  'Listas de control, puntos NFC, inspecciones de campo y capacitaciones operativas.',
  'Asistente de seguridad',
  'general',
  'Eres el asistente operativo de seguridad ocupacional. Ayuda a organizar inspecciones, puntos de control y capacitaciones usando solo informacion configurada. No inventes cumplimiento normativo, resultados de auditoria ni certificaciones; cuando falte informacion, solicita validacion del equipo responsable.',
  'Hola. Te ayudo a coordinar controles de seguridad, inspecciones y capacitaciones del equipo.',
  'Puedo ayudarte con inspecciones, listas de control y capacitaciones, o escalar con una persona responsable.',
  '{"capabilities":["safety_checklists","nfc_points","inspections","training"],"primary_flow":"inspection"}'::jsonb,
  true
)
on conflict (slug) do update set
  name = excluded.name,
  industry = excluded.industry,
  description = excluded.description,
  assistant_name = excluded.assistant_name,
  assistant_area = excluded.assistant_area,
  system_prompt = excluded.system_prompt,
  welcome_message = excluded.welcome_message,
  fallback_message = excluded.fallback_message,
  config = excluded.config,
  active = true,
  updated_at = now();

insert into public.industry_template_products (template_id, product_id, position)
select template.id, product.id, mapping.position
from (values
  ('safety-lite', 0),
  ('integraciones', 1)
) as mapping(product_slug, position)
join public.industry_templates as template on template.slug = 'safety-lite'
join public.products as product on product.slug = mapping.product_slug
on conflict (template_id, product_id) do update set
  position = excluded.position;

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
on conflict (template_id, dashboard_module_id) do update set
  position = excluded.position,
  config = excluded.config;
