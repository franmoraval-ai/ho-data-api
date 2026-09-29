create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint products_slug_check check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')
);

create table if not exists public.company_products (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  status text not null default 'active',
  started_at date,
  ends_at date,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint company_products_company_product_key unique (company_id, product_id),
  constraint company_products_status_check
    check (status in ('active', 'paused', 'cancelled', 'expired')),
  constraint company_products_dates_check
    check (ends_at is null or started_at is null or ends_at >= started_at),
  constraint company_products_config_check check (jsonb_typeof(config) = 'object')
);

create table if not exists public.dashboard_modules (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  icon text not null,
  route text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint dashboard_modules_slug_check check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint dashboard_modules_route_check check (route like '/%')
);

create table if not exists public.company_dashboard_modules (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  dashboard_module_id uuid not null references public.dashboard_modules(id) on delete restrict,
  enabled boolean not null default true,
  position integer not null default 0,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint company_dashboard_modules_company_module_key
    unique (company_id, dashboard_module_id),
  constraint company_dashboard_modules_position_check check (position >= 0),
  constraint company_dashboard_modules_config_check
    check (jsonb_typeof(config) = 'object')
);

create index if not exists company_products_company_status_idx
  on public.company_products (company_id, status);
create index if not exists company_products_product_idx
  on public.company_products (product_id);
create index if not exists company_dashboard_modules_company_position_idx
  on public.company_dashboard_modules (company_id, enabled, position);
create index if not exists company_dashboard_modules_module_idx
  on public.company_dashboard_modules (dashboard_module_id);

insert into public.products (name, slug, description)
values
  ('WhatsApp Comercial', 'whatsapp-comercial', 'Atención comercial y seguimiento de oportunidades por WhatsApp.'),
  ('WhatsApp RRHH', 'whatsapp-rrhh', 'Atención automatizada para consultas y procesos de recursos humanos.'),
  ('Automatización de Reservaciones', 'automatizacion-reservaciones', 'Gestión automatizada de solicitudes y confirmaciones de reservas.'),
  ('Check-in / Check-out', 'check-in-check-out', 'Flujos digitales de entrada y salida.'),
  ('Incidencias', 'incidencias', 'Registro, asignación y seguimiento de incidencias.'),
  ('Analítica', 'analitica', 'Métricas operativas y comerciales.'),
  ('CRM', 'crm', 'Gestión de contactos, oportunidades y pipeline.'),
  ('Automatización de procesos', 'automatizacion-procesos', 'Orquestación de tareas y procesos empresariales.'),
  ('Integraciones', 'integraciones', 'Conexión con sistemas y servicios externos.'),
  ('Dashboards', 'dashboards', 'Paneles configurables para seguimiento de operación.'),
  ('IA Empresarial', 'ia-empresarial', 'Asistentes y automatizaciones impulsadas por IA.')
on conflict (slug) do nothing;

insert into public.dashboard_modules (name, slug, description, icon, route)
values
  ('Conversaciones', 'conversaciones', 'Conversaciones y atención de canales conectados.', 'MessageSquareText', '/conversations'),
  ('CRM', 'crm', 'Contactos, oportunidades y pipeline comercial.', 'ContactRound', '/leads'),
  ('Analítica', 'analitica', 'Indicadores y análisis de la operación.', 'ChartNoAxesCombined', '/modules/analytics'),
  ('Reservaciones', 'reservaciones', 'Solicitudes, confirmaciones y estado de reservas.', 'CalendarDays', '/modules/reservations'),
  ('Check-in', 'check-in', 'Entradas programadas, pendientes y completadas.', 'LogIn', '/modules/check-in'),
  ('Check-out', 'check-out', 'Salidas programadas, pendientes y completadas.', 'LogOut', '/modules/check-out'),
  ('Incidencias', 'incidencias', 'Incidencias, casos escalados y tiempos de respuesta.', 'TriangleAlert', '/modules/incidents'),
  ('RRHH', 'rrhh', 'Consultas, solicitudes y casos de colaboradores.', 'UsersRound', '/modules/hr'),
  ('Automatizaciones', 'automatizaciones', 'Flujos y procesos automatizados.', 'Workflow', '/modules/automations'),
  ('Integraciones', 'integraciones', 'Conexiones activas con servicios externos.', 'Plug', '/modules/integrations')
on conflict (slug) do nothing;

create or replace function public.has_active_company_membership()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.company_members as membership
    where membership.user_id = (select auth.uid())
      and membership.active = true
  );
$$;

revoke all on function public.has_active_company_membership() from public;
grant execute on function public.has_active_company_membership() to authenticated;

alter table public.products enable row level security;
alter table public.company_products enable row level security;
alter table public.dashboard_modules enable row level security;
alter table public.company_dashboard_modules enable row level security;

grant select, insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.company_products to authenticated;
grant select, insert, update, delete on public.dashboard_modules to authenticated;
grant select, insert, update, delete on public.company_dashboard_modules to authenticated;

create policy "active members read product catalog"
on public.products
for select
to authenticated
using (
  (active and public.has_active_company_membership())
  or public.is_internal_operator()
);

create policy "internal operators manage product catalog"
on public.products
for all
to authenticated
using (public.is_internal_operator())
with check (public.is_internal_operator());

create policy "members read company products"
on public.company_products
for select
to authenticated
using (
  public.is_active_company_member(company_id)
  or public.is_internal_operator()
);

create policy "internal operators manage company products"
on public.company_products
for all
to authenticated
using (public.is_internal_operator())
with check (public.is_internal_operator());

create policy "active members read module catalog"
on public.dashboard_modules
for select
to authenticated
using (
  (active and public.has_active_company_membership())
  or public.is_internal_operator()
);

create policy "internal operators manage module catalog"
on public.dashboard_modules
for all
to authenticated
using (public.is_internal_operator())
with check (public.is_internal_operator());

create policy "members read company modules"
on public.company_dashboard_modules
for select
to authenticated
using (
  public.is_active_company_member(company_id)
  or public.is_internal_operator()
);

create policy "internal operators manage company modules"
on public.company_dashboard_modules
for all
to authenticated
using (public.is_internal_operator())
with check (public.is_internal_operator());