alter table public.whatsapp_numbers
add column if not exists mode text not null default 'commercial';

alter table public.whatsapp_numbers
drop constraint if exists whatsapp_numbers_mode_check;

alter table public.whatsapp_numbers
add constraint whatsapp_numbers_mode_check
check (mode in ('commercial', 'notifications'));

create table public.whatsapp_delivery_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  whatsapp_number_id uuid not null references public.whatsapp_numbers(id) on delete cascade,
  whatsapp_message_id text not null unique,
  status text not null,
  status_at timestamptz not null,
  error_code integer,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint whatsapp_delivery_events_status_check
    check (status in ('sent', 'delivered', 'read', 'failed'))
);

create index whatsapp_delivery_events_company_status_idx
on public.whatsapp_delivery_events (company_id, status, status_at desc);

alter table public.whatsapp_delivery_events enable row level security;

create policy "active members read whatsapp delivery events"
on public.whatsapp_delivery_events
for select
to authenticated
using (public.is_active_company_member(company_id));

create policy "internal operators read client whatsapp delivery events"
on public.whatsapp_delivery_events
for select
to authenticated
using (public.is_internal_operator());

revoke all on public.whatsapp_delivery_events from anon, authenticated;
grant select on public.whatsapp_delivery_events to authenticated;
grant select, insert, update on public.whatsapp_delivery_events to service_role;

create or replace function public.record_whatsapp_delivery_status(
  target_phone_number_id text,
  target_message_id text,
  target_status text,
  target_status_at timestamptz,
  target_error_code integer default null,
  target_error_message text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_company_id uuid;
  target_whatsapp_number_id uuid;
begin
  if target_status not in ('sent', 'delivered', 'read', 'failed') then
    return false;
  end if;

  select whatsapp_number.company_id, whatsapp_number.id
  into target_company_id, target_whatsapp_number_id
  from public.whatsapp_numbers as whatsapp_number
  where whatsapp_number.phone_number_id = target_phone_number_id
    and whatsapp_number.active = true
  limit 1;

  if target_company_id is null then
    return false;
  end if;

  insert into public.whatsapp_delivery_events (
    company_id,
    whatsapp_number_id,
    whatsapp_message_id,
    status,
    status_at,
    error_code,
    error_message
  )
  values (
    target_company_id,
    target_whatsapp_number_id,
    target_message_id,
    target_status,
    target_status_at,
    target_error_code,
    left(target_error_message, 500)
  )
  on conflict (whatsapp_message_id) do update
  set
    status = excluded.status,
    status_at = excluded.status_at,
    error_code = excluded.error_code,
    error_message = excluded.error_message,
    updated_at = now()
  where excluded.status_at > public.whatsapp_delivery_events.status_at
    or (
      excluded.status_at = public.whatsapp_delivery_events.status_at
      and case excluded.status
        when 'sent' then 1
        when 'delivered' then 2
        when 'read' then 3
        when 'failed' then 4
      end >= case public.whatsapp_delivery_events.status
        when 'sent' then 1
        when 'delivered' then 2
        when 'read' then 3
        when 'failed' then 4
      end
    );

  return true;
end;
$$;

revoke all on function public.record_whatsapp_delivery_status(
  text,
  text,
  text,
  timestamptz,
  integer,
  text
) from public;

grant execute on function public.record_whatsapp_delivery_status(
  text,
  text,
  text,
  timestamptz,
  integer,
  text
) to service_role;

insert into public.companies (
  name,
  slug,
  is_internal,
  lifecycle,
  status,
  service_status,
  commercial_status,
  started_at
)
values (
  'HO Seguridad',
  'ho-seguridad',
  false,
  'customer',
  'active',
  'active',
  'won',
  current_date
)
on conflict (slug) do update
set
  lifecycle = 'customer',
  status = 'active',
  service_status = 'active';

insert into public.whatsapp_numbers (
  company_id,
  phone_number_id,
  label,
  active,
  assistant_id,
  mode
)
select
  company.id,
  '1277605688775376',
  '+506 8606 0746',
  true,
  null,
  'notifications'
from public.companies as company
where company.slug = 'ho-seguridad'
on conflict (phone_number_id) do update
set
  company_id = excluded.company_id,
  label = excluded.label,
  active = true,
  assistant_id = null,
  mode = 'notifications';