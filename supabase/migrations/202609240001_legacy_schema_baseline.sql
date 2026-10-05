create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

create table public.company_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'agent',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint company_members_company_id_user_id_key unique (company_id, user_id),
  constraint company_members_role_check
    check (role in ('owner', 'admin', 'manager', 'agent', 'viewer'))
);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  phone_number text not null,
  name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint contacts_company_id_phone_number_key unique (company_id, phone_number)
);

create table public.assistants (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  area text not null default 'general',
  system_prompt text not null,
  welcome_message text,
  fallback_message text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint assistants_company_id_area_key unique (company_id, area)
);

create table public.whatsapp_numbers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  phone_number_id text not null unique,
  label text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  assistant_id uuid references public.assistants(id) on delete set null
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  whatsapp_number_id uuid not null references public.whatsapp_numbers(id) on delete cascade,
  status text not null default 'open',
  last_message_at timestamptz default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  topic text,
  is_active boolean not null default true,
  closed_at timestamptz
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  business_name text,
  contact_person text,
  need_summary text,
  current_system text,
  company_size text,
  interest text,
  stage text not null default 'new',
  qualified boolean not null default false,
  human_followup boolean not null default false,
  source text not null default 'whatsapp',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  requested_demo_text text,
  requested_demo_at timestamptz,
  notification_required boolean not null default false,
  constraint leads_company_id_conversation_id_key unique (company_id, conversation_id),
  constraint leads_stage_check
    check (stage in ('new', 'qualified', 'follow_up', 'demo', 'proposal', 'won', 'lost'))
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  whatsapp_message_id text unique,
  phone_number text,
  contact_name text,
  message_type text,
  message_text text,
  direction text default 'inbound',
  status text,
  raw_payload jsonb,
  created_at timestamptz default now(),
  company_id uuid references public.companies(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  conversation_id uuid references public.conversations(id) on delete set null
);

create table public.notification_recipients (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text,
  channel text not null,
  destination text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint notification_recipients_company_id_channel_destination_key
    unique (company_id, channel, destination),
  constraint notification_recipients_channel_check
    check (channel in ('whatsapp', 'email'))
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete cascade,
  channel text not null,
  destination text,
  status text not null default 'pending',
  message text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_channel_check check (channel in ('whatsapp', 'email')),
  constraint notifications_status_check check (status in ('pending', 'sent', 'failed'))
);

create index idx_assistants_company on public.assistants (company_id);
create index idx_company_members_company on public.company_members (company_id);
create index idx_company_members_user on public.company_members (user_id);
create index idx_contacts_company on public.contacts (company_id);
create index idx_conversations_company on public.conversations (company_id);
create index idx_conversations_contact on public.conversations (contact_id);
create unique index idx_one_active_conversation_per_contact
  on public.conversations (company_id, contact_id, whatsapp_number_id)
  where is_active = true;
create index idx_leads_company on public.leads (company_id);
create index idx_leads_contact on public.leads (contact_id);
create index idx_leads_stage on public.leads (company_id, stage);
create index idx_messages_company_id on public.messages (company_id);
create index idx_messages_contact on public.messages (contact_id);
create index idx_messages_conversation on public.messages (conversation_id);
create index idx_notification_recipients_company on public.notification_recipients (company_id);
create index idx_notifications_lead on public.notifications (lead_id);
create index idx_whatsapp_numbers_company_id on public.whatsapp_numbers (company_id);