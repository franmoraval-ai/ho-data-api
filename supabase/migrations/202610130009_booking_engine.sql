create table public.booking_resources (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  location_id uuid,
  name text not null,
  resource_type text not null default 'professional',
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint booking_resources_id_company_key unique (id, company_id),
  constraint booking_resources_company_name_key unique (company_id, name),
  constraint booking_resources_type_check check (resource_type in ('professional','station','room','vehicle','equipment','other')),
  constraint booking_resources_location_fk foreign key (location_id, company_id)
    references public.business_locations(id, company_id) on delete restrict
);

create table public.booking_resource_services (
  company_id uuid not null references public.companies(id) on delete cascade,
  resource_id uuid not null,
  service_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (resource_id, service_id),
  constraint booking_resource_services_resource_fk foreign key (resource_id, company_id)
    references public.booking_resources(id, company_id) on delete cascade,
  constraint booking_resource_services_service_fk foreign key (service_id, company_id)
    references public.business_services(id, company_id) on delete cascade
);

create table public.booking_availability_rules (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  resource_id uuid not null,
  weekday smallint not null check (weekday between 0 and 6),
  starts_at time not null,
  ends_at time not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint booking_availability_time_check check (starts_at < ends_at),
  constraint booking_availability_unique unique (resource_id, weekday, starts_at, ends_at),
  constraint booking_availability_resource_fk foreign key (resource_id, company_id)
    references public.booking_resources(id, company_id) on delete cascade
);

create table public.booking_blackouts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  resource_id uuid,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint booking_blackouts_time_check check (starts_at < ends_at),
  constraint booking_blackouts_resource_fk foreign key (resource_id, company_id)
    references public.booking_resources(id, company_id) on delete cascade
);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  service_id uuid not null,
  resource_id uuid not null,
  location_id uuid,
  contact_id uuid references public.contacts(id) on delete set null,
  customer_name text not null,
  customer_phone text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'pending',
  source text not null default 'manual',
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint appointments_id_company_key unique (id, company_id),
  constraint appointments_time_check check (starts_at < ends_at),
  constraint appointments_status_check check (status in ('pending','confirmed','completed','cancelled','no_show')),
  constraint appointments_source_check check (source in ('manual','whatsapp','web','import')),
  constraint appointments_service_fk foreign key (service_id, company_id)
    references public.business_services(id, company_id) on delete restrict,
  constraint appointments_resource_fk foreign key (resource_id, company_id)
    references public.booking_resources(id, company_id) on delete restrict,
  constraint appointments_location_fk foreign key (location_id, company_id)
    references public.business_locations(id, company_id) on delete restrict
);

create index booking_resources_company_active_idx on public.booking_resources (company_id, active, name);
create index booking_availability_resource_day_idx on public.booking_availability_rules (company_id, resource_id, weekday, starts_at);
create index booking_blackouts_company_time_idx on public.booking_blackouts (company_id, starts_at, ends_at);
create index appointments_company_time_idx on public.appointments (company_id, starts_at, status);
create index appointments_resource_time_idx on public.appointments (resource_id, starts_at, ends_at)
  where status in ('pending','confirmed');

create or replace function public.prevent_appointment_conflicts()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status not in ('pending', 'confirmed') then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.resource_id::text, 0));
  if exists (
    select 1 from public.appointments as appointment
    where appointment.resource_id = new.resource_id
      and appointment.company_id = new.company_id
      and appointment.status in ('pending','confirmed')
      and appointment.id <> new.id
      and appointment.starts_at < new.ends_at
      and appointment.ends_at > new.starts_at
  ) or exists (
    select 1 from public.booking_blackouts as blackout
    where blackout.company_id = new.company_id
      and (blackout.resource_id is null or blackout.resource_id = new.resource_id)
      and blackout.starts_at < new.ends_at
      and blackout.ends_at > new.starts_at
  ) then
    raise exception 'appointment_conflict';
  end if;
  return new;
end;
$$;

create trigger appointments_prevent_conflicts
before insert or update of resource_id, starts_at, ends_at, status on public.appointments
for each row execute function public.prevent_appointment_conflicts();

revoke all on function public.prevent_appointment_conflicts() from public, anon, authenticated;

alter table public.booking_resources enable row level security;
alter table public.booking_resource_services enable row level security;
alter table public.booking_availability_rules enable row level security;
alter table public.booking_blackouts enable row level security;
alter table public.appointments enable row level security;

grant select, insert, update, delete on public.booking_resources, public.booking_resource_services,
  public.booking_availability_rules, public.booking_blackouts, public.appointments to authenticated;

create policy "members read booking resources" on public.booking_resources for select to authenticated
using (public.is_active_company_member(company_id));
create policy "managers manage booking resources" on public.booking_resources for all to authenticated
using (public.has_company_role(company_id, array['owner','admin','manager']::text[]))
with check (public.has_company_role(company_id, array['owner','admin','manager']::text[]));

create policy "members read resource services" on public.booking_resource_services for select to authenticated
using (public.is_active_company_member(company_id));
create policy "managers manage resource services" on public.booking_resource_services for all to authenticated
using (public.has_company_role(company_id, array['owner','admin','manager']::text[]))
with check (public.has_company_role(company_id, array['owner','admin','manager']::text[]));

create policy "members read availability" on public.booking_availability_rules for select to authenticated
using (public.is_active_company_member(company_id));
create policy "managers manage availability" on public.booking_availability_rules for all to authenticated
using (public.has_company_role(company_id, array['owner','admin','manager']::text[]))
with check (public.has_company_role(company_id, array['owner','admin','manager']::text[]));

create policy "members read blackouts" on public.booking_blackouts for select to authenticated
using (public.is_active_company_member(company_id));
create policy "managers manage blackouts" on public.booking_blackouts for all to authenticated
using (public.has_company_role(company_id, array['owner','admin','manager']::text[]))
with check (public.has_company_role(company_id, array['owner','admin','manager']::text[]));

create policy "members read appointments" on public.appointments for select to authenticated
using (public.is_active_company_member(company_id));
create policy "managers manage appointments" on public.appointments for all to authenticated
using (public.has_company_role(company_id, array['owner','admin','manager']::text[]))
with check (public.has_company_role(company_id, array['owner','admin','manager']::text[]));
