alter table public.companies
  add column if not exists lifecycle text not null default 'customer',
  add column if not exists is_internal boolean not null default false,
  add column if not exists service_status text not null default 'active',
  add column if not exists commercial_status text not null default 'active',
  add column if not exists primary_contact_name text,
  add column if not exists primary_contact_email text,
  add column if not exists primary_contact_phone text,
  add column if not exists started_at date,
  add column if not exists next_renewal_at date,
  add column if not exists notes text;

update public.companies
set is_internal = true
where lower(trim(name)) = 'ho data';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'companies_lifecycle_check'
      and conrelid = 'public.companies'::regclass
  ) then
    alter table public.companies
      add constraint companies_lifecycle_check
      check (lifecycle in ('prospect', 'qualified', 'customer', 'paused', 'churned'));
  end if;
end;
$$;

create or replace function public.is_internal_operator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.company_members as membership
    inner join public.companies as company
      on company.id = membership.company_id
    where membership.user_id = (select auth.uid())
      and membership.active = true
      and membership.role::text in ('owner', 'admin', 'manager')
      and company.is_internal = true
  );
$$;

revoke all on function public.is_internal_operator() from public;
grant execute on function public.is_internal_operator() to authenticated;

drop policy if exists "internal operators read companies" on public.companies;
create policy "internal operators read companies"
on public.companies
for select
to authenticated
using (public.is_internal_operator());

drop policy if exists "internal operators read company members" on public.company_members;
create policy "internal operators read company members"
on public.company_members
for select
to authenticated
using (public.is_internal_operator());

drop policy if exists "internal operators read client conversations" on public.conversations;
create policy "internal operators read client conversations"
on public.conversations
for select
to authenticated
using (public.is_internal_operator());

drop policy if exists "internal operators read client whatsapp numbers" on public.whatsapp_numbers;
create policy "internal operators read client whatsapp numbers"
on public.whatsapp_numbers
for select
to authenticated
using (public.is_internal_operator());

drop policy if exists "internal operators read client assistants" on public.assistants;
create policy "internal operators read client assistants"
on public.assistants
for select
to authenticated
using (public.is_internal_operator());

drop policy if exists "internal operators read client notifications" on public.notifications;
create policy "internal operators read client notifications"
on public.notifications
for select
to authenticated
using (public.is_internal_operator());