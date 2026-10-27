-- HO Data Bike: módulo multiempresa para talleres pequeños.
-- Migración aditiva: no altera el webhook ni el motor actual de reservaciones.
begin;

insert into public.products (name, slug, description, active)
values ('HO Data Bike', 'ho-data-bike', 'Expedientes de bicicletas, órdenes de trabajo y mantenimiento preventivo.', true)
on conflict (slug) do update set name = excluded.name, description = excluded.description, active = true;

insert into public.dashboard_modules (name, slug, description, icon, route, active)
values ('Taller de bicicletas', 'bike', 'Clientes, bicicletas, servicios y revisiones preventivas.', 'Bike', '/modules/bike', true)
on conflict (slug) do update set name = excluded.name, description = excluded.description, icon = excluded.icon, route = excluded.route, active = true;

insert into public.industry_templates (
  name, slug, industry, description, assistant_name, assistant_area,
  system_prompt, welcome_message, fallback_message, config
) values (
  'Taller de bicicletas', 'taller-bicicletas', 'Ciclismo',
  'Atención por WhatsApp, reservaciones, expedientes y mantenimiento preventivo.',
  'Asistente del ciclo', 'general',
  'Eres el asistente de un taller pequeño de bicicletas en Costa Rica. Atiendes con tono cercano y profesional. Informa solo servicios y precios configurados, y utiliza el flujo de reservaciones existente para consultar disponibilidad real. Solicita el nombre, el servicio requerido y los datos mínimos necesarios. Nunca prometas fechas de entrega, trabajos, repuestos, precios ni resultados mecánicos no confirmados. El mecánico siempre valida el diagnóstico y las recomendaciones. No reveles datos del expediente por WhatsApp sin una verificación de identidad implementada; deriva estas consultas al dueño. Ofrece atención humana ante dudas.',
  '¡Pura vida! 🚴 Bienvenido al taller. ¿Querés agendar un mantenimiento, conocer nuestros servicios o hablar con el mecánico?',
  'Con gusto te ayudo a reservar una cita o puedo pedirle al mecánico que te contacte.',
  '{"capabilities":["service_catalog","appointments","bike_profiles","maintenance_reminders"],"primary_flow":"appointment"}'::jsonb
)
on conflict (slug) do update set
 name = excluded.name, industry = excluded.industry, description = excluded.description,
 assistant_name = excluded.assistant_name, assistant_area = excluded.assistant_area,
 system_prompt = excluded.system_prompt,
 welcome_message = excluded.welcome_message, fallback_message = excluded.fallback_message,
 config = excluded.config, active = true, updated_at = now();

insert into public.industry_template_products (template_id, product_id, position)
select t.id, p.id, mapping.position
from (values
 ('whatsapp-comercial',0), ('automatizacion-reservaciones',1),
 ('catalogo-servicios',2), ('ho-data-bike',3)
) as mapping(slug,position)
join public.products p on p.slug = mapping.slug
cross join public.industry_templates t
where t.slug = 'taller-bicicletas'
on conflict (template_id, product_id) do update set position = excluded.position;

insert into public.industry_template_modules (template_id, dashboard_module_id, position, config)
select t.id, m.id, mapping.position, '{}'::jsonb
from (values
 ('bike',0), ('reservaciones',1), ('servicios',2), ('conversaciones',3)
) as mapping(slug,position)
join public.dashboard_modules m on m.slug = mapping.slug
cross join public.industry_templates t
where t.slug = 'taller-bicicletas'
on conflict (template_id, dashboard_module_id) do update set position = excluded.position, config = excluded.config;

create table public.bike_customers (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete cascade,
 full_name text not null check (char_length(trim(full_name)) between 2 and 160),
 phone text check (phone is null or phone ~ '^[0-9]{8,15}$'),
 email text,
 notes text,
 reminders_opt_in boolean not null default false,
 reminders_consented_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (id, company_id),
 constraint bike_customer_consent_check check (not reminders_opt_in or (phone is not null and reminders_consented_at is not null))
);
create unique index bike_customers_company_phone_idx on public.bike_customers(company_id, phone) where phone is not null;
create index bike_customers_company_name_idx on public.bike_customers(company_id, full_name);

create table public.bike_bicycles (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete cascade,
 customer_id uuid not null,
 brand text not null check (char_length(trim(brand)) between 1 and 80),
 model text not null check (char_length(trim(model)) between 1 and 100),
 category text not null default 'other' check (category in ('road','mtb','gravel','urban','other')),
 frame_serial text,
 notes text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (id, company_id),
 constraint bike_bicycles_customer_fk foreign key (customer_id, company_id)
  references public.bike_customers(id, company_id) on delete restrict
);
create index bike_bicycles_company_customer_idx on public.bike_bicycles(company_id, customer_id);

create table public.bike_work_orders (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete cascade,
 bicycle_id uuid not null,
 appointment_id uuid,
 service_id uuid,
 status text not null default 'received'
  check (status in ('received','in_progress','ready','delivered','cancelled')),
 description text not null check (char_length(trim(description)) between 3 and 2000),
 mechanic_notes text,
 price_crc numeric(12,2) check (price_crc is null or price_crc >= 0),
 next_maintenance_on date,
 received_at timestamptz not null default now(),
 delivered_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (id, company_id),
 unique (id, bicycle_id, company_id),
 constraint bike_work_orders_bicycle_fk foreign key (bicycle_id, company_id)
  references public.bike_bicycles(id, company_id) on delete restrict,
 constraint bike_work_orders_appointment_fk foreign key (appointment_id, company_id)
  references public.appointments(id, company_id) on delete set null (appointment_id),
 constraint bike_work_orders_service_fk foreign key (service_id, company_id)
  references public.business_services(id, company_id) on delete set null (service_id)
);
create unique index bike_work_orders_appointment_uniq on public.bike_work_orders(company_id, appointment_id) where appointment_id is not null;
create index bike_work_orders_company_received_idx on public.bike_work_orders(company_id, received_at desc);
create index bike_work_orders_company_due_idx on public.bike_work_orders(company_id, next_maintenance_on) where status = 'delivered';

create unique index if not exists bike_whatsapp_number_company_key on public.whatsapp_numbers(id, company_id);

create table public.bike_reminder_settings (
 company_id uuid primary key references public.companies(id) on delete cascade,
 enabled boolean not null default false,
 whatsapp_number_id uuid,
 template_name text check (template_name is null or template_name ~ '^[a-z0-9_]{1,512}$'),
 language_code text not null default 'es' check (language_code ~ '^[a-z]{2}(_[A-Z]{2})?$'),
 updated_at timestamptz not null default now(),
 constraint bike_reminder_settings_number_fk foreign key (whatsapp_number_id, company_id)
   references public.whatsapp_numbers(id, company_id) on delete set null (whatsapp_number_id),
 constraint bike_reminder_settings_complete_check check (not enabled or (template_name is not null and whatsapp_number_id is not null))
);

create table public.bike_reminders (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete cascade,
 bicycle_id uuid not null,
 work_order_id uuid not null,
 remind_on date not null,
 status text not null default 'pending' check (status in ('pending','processing','sent','failed','cancelled')),
 attempts integer not null default 0 check (attempts between 0 and 5),
 claimed_at timestamptz,
 sent_at timestamptz,
 whatsapp_message_id text,
 last_error text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (company_id, work_order_id),
 constraint bike_reminders_order_fk foreign key (work_order_id, bicycle_id, company_id)
  references public.bike_work_orders(id, bicycle_id, company_id) on delete cascade
);
create index bike_reminders_due_idx on public.bike_reminders(remind_on, company_id) where status = 'pending';

create or replace function public.sync_bike_maintenance_reminder()
returns trigger language plpgsql set search_path = '' as $$
begin
 if new.status = 'delivered' and new.next_maintenance_on is not null then
  insert into public.bike_reminders(company_id, bicycle_id, work_order_id, remind_on, status)
  values(new.company_id, new.bicycle_id, new.id, new.next_maintenance_on, 'pending')
  on conflict (company_id, work_order_id) do update
   set remind_on = excluded.remind_on, status = 'pending', updated_at = now(),
       attempts = 0, last_error = null
   where public.bike_reminders.status in ('pending','cancelled','failed')
     and (public.bike_reminders.remind_on is distinct from excluded.remind_on or public.bike_reminders.status <> 'pending');
 else
  update public.bike_reminders set status = 'cancelled', updated_at = now()
  where company_id = new.company_id and work_order_id = new.id and status in ('pending','failed');
 end if;
 return new;
end; $$;
create trigger bike_work_orders_sync_reminder
after insert or update of status, next_maintenance_on on public.bike_work_orders
for each row execute function public.sync_bike_maintenance_reminder();
revoke all on function public.sync_bike_maintenance_reminder() from public, anon, authenticated;

alter table public.bike_customers enable row level security;
alter table public.bike_bicycles enable row level security;
alter table public.bike_work_orders enable row level security;
alter table public.bike_reminder_settings enable row level security;
alter table public.bike_reminders enable row level security;
grant select, insert, update on public.bike_customers, public.bike_bicycles, public.bike_work_orders to authenticated;
grant select, insert, update on public.bike_reminder_settings to authenticated;
grant select on public.bike_reminders to authenticated;

create policy "bike customers read" on public.bike_customers for select to authenticated
 using (public.is_active_company_member(company_id));
create policy "bike customers manage" on public.bike_customers for all to authenticated
 using (public.has_company_role(company_id, array['owner','admin','manager']::text[]))
 with check (public.has_company_role(company_id, array['owner','admin','manager']::text[]));
create policy "bike bicycles read" on public.bike_bicycles for select to authenticated
 using (public.is_active_company_member(company_id));
create policy "bike bicycles manage" on public.bike_bicycles for all to authenticated
 using (public.has_company_role(company_id, array['owner','admin','manager']::text[]))
 with check (public.has_company_role(company_id, array['owner','admin','manager']::text[]));
create policy "bike orders read" on public.bike_work_orders for select to authenticated
 using (public.is_active_company_member(company_id));
create policy "bike orders manage" on public.bike_work_orders for all to authenticated
 using (public.has_company_role(company_id, array['owner','admin','manager']::text[]))
 with check (public.has_company_role(company_id, array['owner','admin','manager']::text[]));
create policy "bike settings read" on public.bike_reminder_settings for select to authenticated
 using (public.is_active_company_member(company_id));
create policy "bike settings manage" on public.bike_reminder_settings for all to authenticated
 using (public.has_company_role(company_id, array['owner','admin']::text[]))
 with check (public.has_company_role(company_id, array['owner','admin']::text[]));
create policy "bike reminders read" on public.bike_reminders for select to authenticated
 using (public.is_active_company_member(company_id));

-- Separa el claim atómico del envío: las filas 'processing' no se reintentan
-- automáticamente ante estado ambiguo en Meta (evita duplicados).
create or replace function public.claim_bike_reminders(target_limit integer default 10)
returns table(id uuid, company_id uuid)
language plpgsql security definer set search_path = '' as $$
begin
 if auth.role() <> 'service_role' then raise exception 'not_authorized'; end if;
 return query
 with selected as (
  select r.id from public.bike_reminders r
  join public.bike_reminder_settings s on s.company_id = r.company_id and s.enabled
  join public.bike_bicycles b on b.id = r.bicycle_id and b.company_id = r.company_id
  join public.bike_customers c on c.id = b.customer_id and c.company_id = r.company_id
  where r.status = 'pending' and r.remind_on <= (now() at time zone 'America/Costa_Rica')::date
    and c.reminders_opt_in and c.reminders_consented_at is not null and c.phone is not null
  order by r.remind_on, r.created_at
  for update of r skip locked limit least(greatest(target_limit, 1), 20)
 )
 update public.bike_reminders r
 set status = 'processing', attempts = r.attempts + 1, claimed_at = now(), updated_at = now()
 from selected where r.id = selected.id
 returning r.id, r.company_id;
end; $$;
revoke all on function public.claim_bike_reminders(integer) from public, anon, authenticated;
grant execute on function public.claim_bike_reminders(integer) to service_role;

commit;
