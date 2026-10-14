create table public.booking_whatsapp_sessions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  step text not null default 'menu',
  service_id uuid,
  resource_id uuid,
  data jsonb not null default '{}'::jsonb,
  completed_appointment_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint booking_whatsapp_sessions_conversation_key unique (company_id, conversation_id),
  constraint booking_whatsapp_sessions_step_check check (step in ('menu','service','resource','date','time','name','confirm','complete')),
  constraint booking_whatsapp_sessions_data_check check (jsonb_typeof(data) = 'object'),
  constraint booking_whatsapp_sessions_service_fk foreign key (service_id, company_id) references public.business_services(id, company_id) on delete set null (service_id),
  constraint booking_whatsapp_sessions_resource_fk foreign key (resource_id, company_id) references public.booking_resources(id, company_id) on delete set null (resource_id),
  constraint booking_whatsapp_sessions_appointment_fk foreign key (completed_appointment_id, company_id) references public.appointments(id, company_id) on delete set null (completed_appointment_id)
);
create index booking_whatsapp_sessions_company_updated_idx on public.booking_whatsapp_sessions (company_id, updated_at desc);
alter table public.booking_whatsapp_sessions enable row level security;
revoke all on public.booking_whatsapp_sessions from public, anon, authenticated;
grant all on public.booking_whatsapp_sessions to service_role;
