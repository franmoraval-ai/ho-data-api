alter table public.whatsapp_numbers
add column if not exists response_sla_minutes integer not null default 30;

alter table public.whatsapp_numbers
drop constraint if exists whatsapp_numbers_response_sla_minutes_check;

alter table public.whatsapp_numbers
add constraint whatsapp_numbers_response_sla_minutes_check
check (response_sla_minutes between 5 and 1440);
