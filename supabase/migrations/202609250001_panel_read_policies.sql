create or replace function public.is_active_company_member(target_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.company_members as membership
    where membership.company_id = target_company_id
      and membership.user_id = (select auth.uid())
      and membership.active = true
  );
$$;

revoke all on function public.is_active_company_member(uuid) from public;
grant execute on function public.is_active_company_member(uuid) to authenticated;

alter table public.company_members enable row level security;
alter table public.companies enable row level security;
alter table public.leads enable row level security;
alter table public.conversations enable row level security;
alter table public.contacts enable row level security;
alter table public.messages enable row level security;
alter table public.whatsapp_numbers enable row level security;
alter table public.assistants enable row level security;
alter table public.notification_recipients enable row level security;
alter table public.notifications enable row level security;

drop policy if exists "members read own active membership" on public.company_members;
create policy "members read own active membership"
on public.company_members
for select
to authenticated
using (
  user_id = (select auth.uid())
  and active = true
);

drop policy if exists "active members read company" on public.companies;
create policy "active members read company"
on public.companies
for select
to authenticated
using (public.is_active_company_member(id));

drop policy if exists "active members read leads" on public.leads;
create policy "active members read leads"
on public.leads
for select
to authenticated
using (public.is_active_company_member(company_id));

drop policy if exists "active members read conversations" on public.conversations;
create policy "active members read conversations"
on public.conversations
for select
to authenticated
using (public.is_active_company_member(company_id));

drop policy if exists "active members read contacts" on public.contacts;
create policy "active members read contacts"
on public.contacts
for select
to authenticated
using (public.is_active_company_member(company_id));

drop policy if exists "active members read messages" on public.messages;
create policy "active members read messages"
on public.messages
for select
to authenticated
using (public.is_active_company_member(company_id));

drop policy if exists "active members read whatsapp numbers" on public.whatsapp_numbers;
create policy "active members read whatsapp numbers"
on public.whatsapp_numbers
for select
to authenticated
using (public.is_active_company_member(company_id));

drop policy if exists "active members read assistants" on public.assistants;
create policy "active members read assistants"
on public.assistants
for select
to authenticated
using (public.is_active_company_member(company_id));

drop policy if exists "active members read notification recipients" on public.notification_recipients;
create policy "active members read notification recipients"
on public.notification_recipients
for select
to authenticated
using (public.is_active_company_member(company_id));

drop policy if exists "active members read notifications" on public.notifications;
create policy "active members read notifications"
on public.notifications
for select
to authenticated
using (public.is_active_company_member(company_id));
