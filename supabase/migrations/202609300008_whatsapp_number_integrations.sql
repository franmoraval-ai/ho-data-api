alter table public.whatsapp_numbers
add column if not exists waba_id text;

create index if not exists whatsapp_numbers_waba_idx
on public.whatsapp_numbers (waba_id)
where waba_id is not null;

create table public.whatsapp_notification_integrations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  whatsapp_number_id uuid not null unique references public.whatsapp_numbers(id) on delete cascade,
  key_hash text not null unique,
  key_hint text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  rotated_at timestamptz not null default now(),
  constraint whatsapp_notification_integrations_key_hash_check
    check (key_hash ~ '^[a-f0-9]{64}$'),
  constraint whatsapp_notification_integrations_key_hint_check
    check (char_length(key_hint) between 4 and 12)
);

alter table public.whatsapp_notification_integrations enable row level security;

revoke all on public.whatsapp_notification_integrations from anon, authenticated;
grant select, insert, update on public.whatsapp_notification_integrations to service_role;

create or replace function public.resolve_operational_notification_phone_id(
  target_key_hash text
)
returns text
language sql
security definer
set search_path = ''
stable
as $$
  select whatsapp_number.phone_number_id
  from public.whatsapp_notification_integrations as integration
  join public.whatsapp_numbers as whatsapp_number
    on whatsapp_number.id = integration.whatsapp_number_id
   and whatsapp_number.company_id = integration.company_id
  where integration.key_hash = target_key_hash
    and integration.active = true
    and whatsapp_number.active = true
    and whatsapp_number.mode = 'notifications'
  limit 1;
$$;

revoke all on function public.resolve_operational_notification_phone_id(text)
from public;

grant execute on function public.resolve_operational_notification_phone_id(text)
to service_role;