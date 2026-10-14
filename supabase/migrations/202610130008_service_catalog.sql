insert into public.products (name, slug, description, active)
values ('Catálogo de servicios', 'catalogo-servicios', 'Servicios, precios, duración, categorías y sucursales.', true)
on conflict (slug) do update set name = excluded.name, description = excluded.description, active = true;

insert into public.dashboard_modules (name, slug, description, icon, route, active)
values ('Servicios', 'servicios', 'Catálogo comercial, precios, duración y disponibilidad.', 'ConciergeBell', '/modules/services', true)
on conflict (slug) do update set name = excluded.name, description = excluded.description,
  icon = excluded.icon, route = excluded.route, active = true;

create table public.business_locations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  address text,
  phone text,
  timezone text not null default 'America/Costa_Rica',
  opening_hours jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint business_locations_id_company_key unique (id, company_id),
  constraint business_locations_company_name_key unique (company_id, name),
  constraint business_locations_hours_check check (jsonb_typeof(opening_hours) = 'object')
);

create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  description text,
  position integer not null default 0 check (position >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_categories_id_company_key unique (id, company_id),
  constraint service_categories_company_name_key unique (company_id, name)
);

create table public.business_services (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  category_id uuid,
  name text not null,
  description text,
  price numeric(12,2),
  currency char(3) not null default 'CRC',
  duration_minutes integer,
  booking_enabled boolean not null default false,
  active boolean not null default true,
  position integer not null default 0 check (position >= 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint business_services_company_name_key unique (company_id, name),
  constraint business_services_id_company_key unique (id, company_id),
  constraint business_services_category_fk foreign key (category_id, company_id)
    references public.service_categories(id, company_id) on delete restrict,
  constraint business_services_price_check check (price is null or price >= 0),
  constraint business_services_duration_check check (duration_minutes is null or duration_minutes between 5 and 1440),
  constraint business_services_currency_check check (currency ~ '^[A-Z]{3}$'),
  constraint business_services_metadata_check check (jsonb_typeof(metadata) = 'object')
);

create table public.business_service_locations (
  company_id uuid not null references public.companies(id) on delete cascade,
  service_id uuid not null,
  location_id uuid not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (service_id, location_id),
  constraint business_service_locations_service_fk foreign key (service_id, company_id)
    references public.business_services(id, company_id) on delete cascade,
  constraint business_service_locations_location_fk foreign key (location_id, company_id)
    references public.business_locations(id, company_id) on delete cascade
);

create index business_locations_company_active_idx on public.business_locations (company_id, active, name);
create index service_categories_company_position_idx on public.service_categories (company_id, active, position);
create index business_services_company_position_idx on public.business_services (company_id, active, position);
create index business_service_locations_company_idx on public.business_service_locations (company_id);

alter table public.business_locations enable row level security;
alter table public.service_categories enable row level security;
alter table public.business_services enable row level security;
alter table public.business_service_locations enable row level security;

grant select, insert, update, delete on public.business_locations to authenticated;
grant select, insert, update, delete on public.service_categories to authenticated;
grant select, insert, update, delete on public.business_services to authenticated;
grant select, insert, update, delete on public.business_service_locations to authenticated;

create policy "members read company locations" on public.business_locations
for select to authenticated using (public.is_active_company_member(company_id));
create policy "managers manage company locations" on public.business_locations
for all to authenticated using (public.has_company_role(company_id, array['owner','admin','manager']::text[]))
with check (public.has_company_role(company_id, array['owner','admin','manager']::text[]));

create policy "members read service categories" on public.service_categories
for select to authenticated using (public.is_active_company_member(company_id));
create policy "managers manage service categories" on public.service_categories
for all to authenticated using (public.has_company_role(company_id, array['owner','admin','manager']::text[]))
with check (public.has_company_role(company_id, array['owner','admin','manager']::text[]));

create policy "members read business services" on public.business_services
for select to authenticated using (public.is_active_company_member(company_id));
create policy "managers manage business services" on public.business_services
for all to authenticated using (public.has_company_role(company_id, array['owner','admin','manager']::text[]))
with check (public.has_company_role(company_id, array['owner','admin','manager']::text[]));

create policy "members read service locations" on public.business_service_locations
for select to authenticated using (public.is_active_company_member(company_id));
create policy "managers manage service locations" on public.business_service_locations
for all to authenticated using (public.has_company_role(company_id, array['owner','admin','manager']::text[]))
with check (public.has_company_role(company_id, array['owner','admin','manager']::text[]));

insert into public.industry_template_products (template_id, product_id, position)
select template.id, product.id, 1
from public.industry_templates as template
cross join public.products as product
where template.slug in ('lavacar-detailing','floristeria-regalos','salon-belleza','consultorio-salud','veterinaria-grooming','taller-mecanico')
  and product.slug = 'catalogo-servicios'
on conflict (template_id, product_id) do update set position = excluded.position;

insert into public.industry_template_modules (template_id, dashboard_module_id, position, config)
select template.id, module.id, 1, '{}'::jsonb
from public.industry_templates as template
cross join public.dashboard_modules as module
where template.slug in ('lavacar-detailing','floristeria-regalos','salon-belleza','consultorio-salud','veterinaria-grooming','taller-mecanico')
  and module.slug = 'servicios'
on conflict (template_id, dashboard_module_id) do update set position = excluded.position;
