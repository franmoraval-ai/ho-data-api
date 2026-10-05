create table public.sinpe_mailbox_integrations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  account_id uuid not null,
  email_address text not null,
  imap_host text not null,
  imap_port integer not null default 993,
  imap_secure boolean not null default true,
  username text not null,
  password_ciphertext text not null,
  password_iv text not null,
  password_auth_tag text not null,
  active boolean not null default true,
  last_synced_at timestamptz,
  last_error text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sinpe_mailbox_integrations_account_company_fkey
    foreign key (account_id, company_id)
    references public.sinpe_payment_accounts(id, company_id) on delete cascade,
  constraint sinpe_mailbox_integrations_account_key unique (account_id),
  constraint sinpe_mailbox_integrations_port_check check (imap_port between 1 and 65535),
  constraint sinpe_mailbox_integrations_email_check
    check (email_address ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
);

create index sinpe_mailbox_integrations_company_active_idx
  on public.sinpe_mailbox_integrations (company_id, active);

alter table public.sinpe_mailbox_integrations enable row level security;

revoke all on public.sinpe_mailbox_integrations from anon, authenticated;
grant select (
  id, company_id, account_id, email_address, imap_host, imap_port, imap_secure,
  username, active, last_synced_at, last_error, created_by, created_at, updated_at
) on public.sinpe_mailbox_integrations to authenticated;
grant all on public.sinpe_mailbox_integrations to service_role;

create policy "members read company SINPE mailbox integrations"
on public.sinpe_mailbox_integrations
for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());

create policy "managers create company SINPE mailbox integrations"
on public.sinpe_mailbox_integrations
for insert to authenticated
with check (
  created_by = (select auth.uid())
  and public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[])
);

create policy "managers update company SINPE mailbox integrations"
on public.sinpe_mailbox_integrations
for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

create policy "managers delete company SINPE mailbox integrations"
on public.sinpe_mailbox_integrations
for delete to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

create or replace function public.upsert_sinpe_mailbox_integration(
  target_company_id uuid,
  target_account_id uuid,
  target_bank text,
  target_sinpe_phone text,
  target_email_address text,
  target_imap_host text,
  target_imap_port integer,
  target_imap_secure boolean,
  target_username text,
  target_password_ciphertext text,
  target_password_iv text,
  target_password_auth_tag text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  resolved_account_id uuid;
begin
  if not public.has_company_role(
    target_company_id,
    array['owner', 'admin', 'manager']::text[]
  ) then
    raise exception 'not_authorized';
  end if;

  if target_account_id is null then
    insert into public.sinpe_payment_accounts (
      company_id, bank, sinpe_phone, alias_key
    ) values (
      target_company_id,
      left(target_bank, 100),
      left(target_sinpe_phone, 20),
      encode(extensions.gen_random_bytes(16), 'hex')
    )
    returning id into resolved_account_id;
  else
    update public.sinpe_payment_accounts
    set bank = left(target_bank, 100),
        sinpe_phone = left(target_sinpe_phone, 20),
        active = true
    where id = target_account_id
      and company_id = target_company_id
    returning id into resolved_account_id;

    if resolved_account_id is null then
      raise exception 'account_not_found';
    end if;
  end if;

  insert into public.sinpe_mailbox_integrations (
    company_id, account_id, email_address, imap_host, imap_port, imap_secure,
    username, password_ciphertext, password_iv, password_auth_tag, created_by
  ) values (
    target_company_id, resolved_account_id, lower(target_email_address),
    lower(target_imap_host), target_imap_port, target_imap_secure,
    target_username, target_password_ciphertext, target_password_iv,
    target_password_auth_tag, (select auth.uid())
  )
  on conflict (account_id) do update
  set email_address = excluded.email_address,
      imap_host = excluded.imap_host,
      imap_port = excluded.imap_port,
      imap_secure = excluded.imap_secure,
      username = excluded.username,
      password_ciphertext = excluded.password_ciphertext,
      password_iv = excluded.password_iv,
      password_auth_tag = excluded.password_auth_tag,
      active = true,
      last_error = null,
      updated_at = now();

  return resolved_account_id;
end;
$$;

revoke all on function public.upsert_sinpe_mailbox_integration(
  uuid, uuid, text, text, text, text, integer, boolean, text, text, text, text
) from public;
grant execute on function public.upsert_sinpe_mailbox_integration(
  uuid, uuid, text, text, text, text, integer, boolean, text, text, text, text
) to authenticated;

create or replace function public.set_sinpe_mailbox_integration_status(
  target_company_id uuid,
  target_integration_id uuid,
  target_active boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_company_role(
    target_company_id,
    array['owner', 'admin', 'manager']::text[]
  ) then
    raise exception 'not_authorized';
  end if;

  update public.sinpe_mailbox_integrations
  set active = target_active,
      updated_at = now()
  where id = target_integration_id
    and company_id = target_company_id;
end;
$$;

revoke all on function public.set_sinpe_mailbox_integration_status(uuid, uuid, boolean) from public;
grant execute on function public.set_sinpe_mailbox_integration_status(uuid, uuid, boolean) to authenticated;