create table public.whatsapp_operational_notifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  whatsapp_number_id uuid not null references public.whatsapp_numbers(id) on delete cascade,
  delivery_event_id uuid unique references public.whatsapp_delivery_events(id) on delete set null,
  whatsapp_message_id text not null unique,
  message_text text not null,
  supervisor_name text,
  recipient_name text,
  recipient_phone text,
  site text,
  category text,
  priority text not null default 'normal',
  sent_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint whatsapp_operational_notifications_message_text_check
    check (char_length(message_text) between 1 and 4000),
  constraint whatsapp_operational_notifications_supervisor_name_check
    check (supervisor_name is null or char_length(supervisor_name) <= 200),
  constraint whatsapp_operational_notifications_recipient_name_check
    check (recipient_name is null or char_length(recipient_name) <= 200),
  constraint whatsapp_operational_notifications_recipient_phone_check
    check (recipient_phone is null or char_length(recipient_phone) <= 40),
  constraint whatsapp_operational_notifications_site_check
    check (site is null or char_length(site) <= 200),
  constraint whatsapp_operational_notifications_category_check
    check (category is null or char_length(category) <= 100),
  constraint whatsapp_operational_notifications_priority_check
    check (priority in ('low', 'normal', 'high', 'critical'))
);

create index whatsapp_operational_notifications_company_sent_idx
on public.whatsapp_operational_notifications (company_id, sent_at desc);

alter table public.whatsapp_operational_notifications enable row level security;

create policy "active members read operational notifications"
on public.whatsapp_operational_notifications
for select
to authenticated
using (public.is_active_company_member(company_id));

create policy "internal operators read operational notifications"
on public.whatsapp_operational_notifications
for select
to authenticated
using (public.is_internal_operator());

revoke all on public.whatsapp_operational_notifications from anon, authenticated;
grant select on public.whatsapp_operational_notifications to authenticated;
grant select, insert, update on public.whatsapp_operational_notifications to service_role;

create or replace function public.link_operational_notification_delivery()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.whatsapp_operational_notifications
  set delivery_event_id = new.id,
      updated_at = now()
  where whatsapp_message_id = new.whatsapp_message_id
    and company_id = new.company_id;

  return new;
end;
$$;

create trigger link_operational_notification_delivery_after_status
after insert or update of whatsapp_message_id on public.whatsapp_delivery_events
for each row
execute function public.link_operational_notification_delivery();

create or replace function public.record_operational_notification(
  target_phone_number_id text,
  target_message_id text,
  target_message_text text,
  target_supervisor_name text,
  target_recipient_name text,
  target_recipient_phone text,
  target_site text,
  target_category text,
  target_priority text,
  target_sent_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_company_id uuid;
  target_whatsapp_number_id uuid;
  target_delivery_event_id uuid;
begin
  if target_priority not in ('low', 'normal', 'high', 'critical') then
    return false;
  end if;

  select whatsapp_number.company_id, whatsapp_number.id
  into target_company_id, target_whatsapp_number_id
  from public.whatsapp_numbers as whatsapp_number
  where whatsapp_number.phone_number_id = target_phone_number_id
    and whatsapp_number.active = true
    and whatsapp_number.mode = 'notifications'
  limit 1;

  if target_company_id is null then
    return false;
  end if;

  select delivery.id
  into target_delivery_event_id
  from public.whatsapp_delivery_events as delivery
  where delivery.whatsapp_message_id = target_message_id
    and delivery.company_id = target_company_id
  limit 1;

  insert into public.whatsapp_operational_notifications (
    company_id,
    whatsapp_number_id,
    delivery_event_id,
    whatsapp_message_id,
    message_text,
    supervisor_name,
    recipient_name,
    recipient_phone,
    site,
    category,
    priority,
    sent_at
  )
  values (
    target_company_id,
    target_whatsapp_number_id,
    target_delivery_event_id,
    target_message_id,
    target_message_text,
    target_supervisor_name,
    target_recipient_name,
    target_recipient_phone,
    target_site,
    target_category,
    target_priority,
    target_sent_at
  )
  on conflict (whatsapp_message_id) do update
  set
    delivery_event_id = coalesce(excluded.delivery_event_id, public.whatsapp_operational_notifications.delivery_event_id),
    message_text = excluded.message_text,
    supervisor_name = excluded.supervisor_name,
    recipient_name = excluded.recipient_name,
    recipient_phone = excluded.recipient_phone,
    site = excluded.site,
    category = excluded.category,
    priority = excluded.priority,
    sent_at = excluded.sent_at,
    updated_at = now()
  where public.whatsapp_operational_notifications.company_id = excluded.company_id;

  return true;
end;
$$;

revoke all on function public.record_operational_notification(
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  timestamptz
) from public;

grant execute on function public.record_operational_notification(
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  timestamptz
) to service_role;