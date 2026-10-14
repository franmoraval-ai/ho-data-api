create table public.industry_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  industry text not null,
  description text,
  assistant_name text not null,
  assistant_area text not null default 'general',
  system_prompt text not null,
  welcome_message text,
  fallback_message text,
  config jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint industry_templates_slug_check check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint industry_templates_config_check check (jsonb_typeof(config) = 'object')
);

create table public.industry_template_products (
  template_id uuid not null references public.industry_templates(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  position integer not null default 0 check (position >= 0),
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  primary key (template_id, product_id)
);

create table public.industry_template_modules (
  template_id uuid not null references public.industry_templates(id) on delete cascade,
  dashboard_module_id uuid not null references public.dashboard_modules(id) on delete cascade,
  position integer not null default 0 check (position >= 0),
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  primary key (template_id, dashboard_module_id)
);

create table public.company_template_installations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  template_id uuid not null references public.industry_templates(id) on delete restrict,
  template_snapshot jsonb not null,
  installed_by uuid references auth.users(id) on delete set null,
  installed_at timestamptz not null default now(),
  constraint company_template_installations_company_key unique (company_id),
  constraint company_template_installations_snapshot_check check (jsonb_typeof(template_snapshot) = 'object')
);

create index industry_templates_active_industry_idx
  on public.industry_templates (active, industry, name);
create index company_template_installations_template_idx
  on public.company_template_installations (template_id);

create or replace function public.assign_company_default_assistant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.mode = 'commercial' and new.assistant_id is null then
    select assistant.id
    into new.assistant_id
    from public.assistants as assistant
    where assistant.company_id = new.company_id
      and assistant.area = 'general'
      and assistant.active = true
    order by assistant.created_at
    limit 1;
  end if;
  return new;
end;
$$;

drop trigger if exists whatsapp_numbers_assign_default_assistant on public.whatsapp_numbers;
create trigger whatsapp_numbers_assign_default_assistant
before insert or update of company_id, mode, assistant_id
on public.whatsapp_numbers
for each row execute function public.assign_company_default_assistant();

revoke all on function public.assign_company_default_assistant() from public, anon, authenticated;

alter table public.industry_templates enable row level security;
alter table public.industry_template_products enable row level security;
alter table public.industry_template_modules enable row level security;
alter table public.company_template_installations enable row level security;

grant select on public.industry_templates to authenticated;
grant select on public.industry_template_products to authenticated;
grant select on public.industry_template_modules to authenticated;
grant select on public.company_template_installations to authenticated;

create policy "internal operators read industry templates"
on public.industry_templates for select to authenticated
using (public.is_internal_operator());

create policy "internal operators read industry template products"
on public.industry_template_products for select to authenticated
using (public.is_internal_operator());

create policy "internal operators read industry template modules"
on public.industry_template_modules for select to authenticated
using (public.is_internal_operator());

create policy "internal operators read company template installations"
on public.company_template_installations for select to authenticated
using (public.is_internal_operator());

insert into public.industry_templates (
  name, slug, industry, description, assistant_name, system_prompt, welcome_message, fallback_message, config
)
values
  ('Lavacar y detailing', 'lavacar-detailing', 'Automotriz', 'Reservas, paquetes, estado del vehículo y seguimiento comercial.', 'Asistente de servicio', 'Eres el asistente de un lavacar y centro de detailing. Explica únicamente los servicios configurados, recopila el vehículo y la necesidad del cliente, ayuda a solicitar una cita y transfiere a una persona cuando no tengas información confirmada. Nunca inventes precios ni disponibilidad.', '¡Hola! 👋 Gracias por escribirnos. Podemos ayudarte a conocer nuestros servicios, solicitar una cita o dar seguimiento a tu vehículo. ¿Qué deseas hacer hoy?', 'Con gusto te ayudo. Puedes consultar servicios, solicitar una cita o pedir atención de una persona.', '{"capabilities":["service_catalog","appointments","payments"],"primary_flow":"appointment"}'),
  ('Floristería y regalos', 'floristeria-regalos', 'Comercio', 'Catálogo, pedidos, dedicatorias, pagos y entregas.', 'Asistente de pedidos', 'Eres el asistente de una floristería. Ayuda a elegir únicamente productos configurados, recopila ocasión, dedicatoria, presupuesto, fecha, franja de entrega y dirección. No confirmes existencias, pagos ni entregas hasta que el negocio los valide.', '¡Hola! 🌷 Qué gusto atenderte. Podemos ayudarte a preparar un detalle especial, consultar opciones o dar seguimiento a un pedido. ¿Para qué ocasión estás buscando?', 'Estoy para ayudarte con productos, pedidos y entregas. También puedo comunicarte con una persona.', '{"capabilities":["service_catalog","orders","payments","delivery"],"primary_flow":"order"}'),
  ('Salón, barbería y belleza', 'salon-belleza', 'Belleza', 'Servicios, profesionales, citas, recordatorios y promociones.', 'Asistente de citas', 'Eres el asistente de un negocio de belleza. Informa solo servicios configurados y ayuda a solicitar, reprogramar o cancelar citas. No confirmes disponibilidad hasta consultar la agenda y ofrece atención humana cuando sea necesario.', '¡Hola! ✨ Bienvenido. Podemos ayudarte a conocer nuestros servicios, encontrar un horario o gestionar tu cita. ¿Qué servicio te interesa?', 'Puedo ayudarte con servicios y citas, o solicitar que una persona continúe la conversación.', '{"capabilities":["service_catalog","appointments","reminders"],"primary_flow":"appointment"}'),
  ('Consultorio médico o dental', 'consultorio-salud', 'Salud', 'Citas, información administrativa, preparación y recordatorios.', 'Asistente del consultorio', 'Eres un asistente administrativo de salud. Gestiona información general y solicitudes de cita. Nunca diagnostiques, prescribas, interpretes resultados ni atiendas emergencias. Ante síntomas urgentes indica que contacten los servicios de emergencia y transfiere a personal humano. Minimiza los datos sensibles solicitados por WhatsApp.', 'Hola 👋 Gracias por contactar al consultorio. Puedo ayudarte con citas e información administrativa. Si se trata de una emergencia, comunícate de inmediato con los servicios de emergencia de tu localidad.', 'Puedo ayudarte con citas e información administrativa. Para temas clínicos solicitaré atención del personal del consultorio.', '{"capabilities":["service_catalog","appointments","documents","privacy_controls"],"primary_flow":"appointment","regulated":true}'),
  ('Veterinaria y grooming', 'veterinaria-grooming', 'Mascotas', 'Citas, perfil de mascota, vacunas, grooming y recordatorios.', 'Asistente veterinario', 'Eres un asistente administrativo para una veterinaria. Ayuda con servicios y solicitudes de cita, recopilando solo datos básicos de la mascota. No diagnostiques ni indiques tratamientos. Ante una posible emergencia recomienda contactar inmediatamente al centro y transfiere a una persona.', '¡Hola! 🐾 Gracias por escribirnos. Podemos ayudarte con citas, grooming e información de nuestros servicios. ¿Cómo se llama tu mascota y qué necesita?', 'Puedo ayudarte con servicios y citas. Si tu mascota presenta una emergencia, contacta inmediatamente al centro.', '{"capabilities":["service_catalog","appointments","pet_profiles","reminders"],"primary_flow":"appointment"}'),
  ('Taller mecánico', 'taller-mecanico', 'Automotriz', 'Recepción, fotografías, cotizaciones, autorizaciones y estado de reparación.', 'Asistente del taller', 'Eres el asistente de un taller mecánico. Recopila vehículo, problema, fotografías y datos de contacto. Ayuda a solicitar una revisión y consultar estados. No diagnostiques fallas, inventes precios ni confirmes reparaciones sin autorización humana.', '¡Hola! 🔧 Gracias por contactar al taller. Podemos ayudarte a solicitar una revisión, enviar información de tu vehículo o consultar el estado de un trabajo. ¿Qué necesitas?', 'Puedo registrar los datos del vehículo y solicitar una revisión, o comunicarte con un asesor.', '{"capabilities":["service_catalog","appointments","case_files","quotes"],"primary_flow":"case"}')
on conflict (slug) do update set
  name = excluded.name,
  industry = excluded.industry,
  description = excluded.description,
  assistant_name = excluded.assistant_name,
  system_prompt = excluded.system_prompt,
  welcome_message = excluded.welcome_message,
  fallback_message = excluded.fallback_message,
  config = excluded.config,
  active = true,
  updated_at = now();

insert into public.industry_template_products (template_id, product_id, position)
select template.id, product.id, product_map.position
from (values
  ('lavacar-detailing', 'whatsapp-comercial', 0), ('lavacar-detailing', 'automatizacion-reservaciones', 1), ('lavacar-detailing', 'crm', 2), ('lavacar-detailing', 'analitica', 3),
  ('floristeria-regalos', 'whatsapp-comercial', 0), ('floristeria-regalos', 'crm', 1), ('floristeria-regalos', 'analitica', 2), ('floristeria-regalos', 'integraciones', 3),
  ('salon-belleza', 'whatsapp-comercial', 0), ('salon-belleza', 'automatizacion-reservaciones', 1), ('salon-belleza', 'crm', 2), ('salon-belleza', 'analitica', 3),
  ('consultorio-salud', 'whatsapp-comercial', 0), ('consultorio-salud', 'automatizacion-reservaciones', 1), ('consultorio-salud', 'analitica', 2),
  ('veterinaria-grooming', 'whatsapp-comercial', 0), ('veterinaria-grooming', 'automatizacion-reservaciones', 1), ('veterinaria-grooming', 'crm', 2),
  ('taller-mecanico', 'whatsapp-comercial', 0), ('taller-mecanico', 'crm', 1), ('taller-mecanico', 'automatizacion-procesos', 2), ('taller-mecanico', 'analitica', 3)
) as product_map(template_slug, product_slug, position)
join public.industry_templates as template on template.slug = product_map.template_slug
join public.products as product on product.slug = product_map.product_slug
on conflict (template_id, product_id) do update set position = excluded.position;

insert into public.industry_template_modules (template_id, dashboard_module_id, position, config)
select template.id, module.id, module_map.position, module_map.config::jsonb
from (values
  ('lavacar-detailing', 'conversaciones', 0, '{}'), ('lavacar-detailing', 'crm', 1, '{}'), ('lavacar-detailing', 'reservaciones', 2, '{}'), ('lavacar-detailing', 'analitica', 3, '{}'),
  ('floristeria-regalos', 'conversaciones', 0, '{}'), ('floristeria-regalos', 'crm', 1, '{}'), ('floristeria-regalos', 'analitica', 2, '{}'),
  ('salon-belleza', 'conversaciones', 0, '{}'), ('salon-belleza', 'reservaciones', 1, '{}'), ('salon-belleza', 'crm', 2, '{}'), ('salon-belleza', 'analitica', 3, '{}'),
  ('consultorio-salud', 'conversaciones', 0, '{}'), ('consultorio-salud', 'reservaciones', 1, '{}'), ('consultorio-salud', 'analitica', 2, '{}'),
  ('veterinaria-grooming', 'conversaciones', 0, '{}'), ('veterinaria-grooming', 'reservaciones', 1, '{}'), ('veterinaria-grooming', 'crm', 2, '{}'),
  ('taller-mecanico', 'conversaciones', 0, '{}'), ('taller-mecanico', 'crm', 1, '{}'), ('taller-mecanico', 'incidencias', 2, '{}'), ('taller-mecanico', 'analitica', 3, '{}')
) as module_map(template_slug, module_slug, position, config)
join public.industry_templates as template on template.slug = module_map.template_slug
join public.dashboard_modules as module on module.slug = module_map.module_slug
on conflict (template_id, dashboard_module_id) do update
set position = excluded.position, config = excluded.config;

create or replace function public.create_client_company_from_template(
  target_name text,
  target_contact_name text,
  target_contact_email text,
  target_contact_phone text,
  target_notes text,
  target_template_id uuid,
  target_product_ids uuid[],
  target_module_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_template public.industry_templates%rowtype;
  new_company_id uuid;
  resolved_product_ids uuid[];
  resolved_module_ids uuid[];
begin
  select * into selected_template
  from public.industry_templates as template
  where template.id = target_template_id and template.active = true;

  if selected_template.id is null then
    raise exception 'invalid_industry_template';
  end if;

  select coalesce(array_agg(distinct product_id), '{}'::uuid[])
  into resolved_product_ids
  from (
    select unnest(coalesce(target_product_ids, '{}'::uuid[])) as product_id
    union
    select assignment.product_id
    from public.industry_template_products as assignment
    where assignment.template_id = selected_template.id
  ) as selected_products;

  select coalesce(array_agg(distinct dashboard_module_id), '{}'::uuid[])
  into resolved_module_ids
  from (
    select unnest(coalesce(target_module_ids, '{}'::uuid[])) as dashboard_module_id
    union
    select assignment.dashboard_module_id
    from public.industry_template_modules as assignment
    where assignment.template_id = selected_template.id
  ) as selected_modules;

  new_company_id := public.create_client_company_with_configuration(
    target_name, target_contact_name, target_contact_email, target_contact_phone,
    target_notes, resolved_product_ids, resolved_module_ids
  );

  update public.company_dashboard_modules as company_module
  set position = template_module.position,
      config = template_module.config
  from public.industry_template_modules as template_module
  where company_module.company_id = new_company_id
    and template_module.template_id = selected_template.id
    and template_module.dashboard_module_id = company_module.dashboard_module_id;

  insert into public.assistants (
    company_id, name, area, system_prompt, welcome_message, fallback_message, active
  ) values (
    new_company_id, selected_template.assistant_name, selected_template.assistant_area,
    selected_template.system_prompt, selected_template.welcome_message,
    selected_template.fallback_message, true
  );

  insert into public.company_template_installations (
    company_id, template_id, template_snapshot, installed_by
  ) values (
    new_company_id,
    selected_template.id,
    jsonb_build_object(
      'name', selected_template.name,
      'slug', selected_template.slug,
      'industry', selected_template.industry,
      'config', selected_template.config
    ),
    (select auth.uid())
  );

  perform public.record_audit_event(
    new_company_id,
    'industry_template.installed',
    'industry_template',
    selected_template.id,
    jsonb_build_object('slug', selected_template.slug, 'industry', selected_template.industry)
  );

  return new_company_id;
end;
$$;

revoke all on function public.create_client_company_from_template(
  text, text, text, text, text, uuid, uuid[], uuid[]
) from public, anon;
grant execute on function public.create_client_company_from_template(
  text, text, text, text, text, uuid, uuid[], uuid[]
) to authenticated;
