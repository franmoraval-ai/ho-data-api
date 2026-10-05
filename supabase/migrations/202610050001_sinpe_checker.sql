create table public.sinpe_payment_accounts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  bank text not null,
  sinpe_phone text not null,
  alias_key text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint sinpe_payment_accounts_id_company_key unique (id, company_id),
  constraint sinpe_payment_accounts_alias_key_check
    check (alias_key ~ '^[a-z0-9][a-z0-9_-]{5,63}$')
);

create index sinpe_payment_accounts_company_active_idx
  on public.sinpe_payment_accounts (company_id, active);

create table public.sinpe_payment_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  account_id uuid not null,
  reference text not null,
  amount numeric(18, 2) not null,
  currency text not null default 'CRC',
  payer_phone text,
  payer_name text,
  status text not null default 'pending',
  expires_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  constraint sinpe_payment_requests_id_company_key unique (id, company_id),
  constraint sinpe_payment_requests_account_company_fkey
    foreign key (account_id, company_id)
    references public.sinpe_payment_accounts(id, company_id) on delete restrict,
  constraint sinpe_payment_requests_amount_check check (amount > 0),
  constraint sinpe_payment_requests_currency_check check (currency ~ '^[A-Z]{3}$'),
  constraint sinpe_payment_requests_status_check
    check (status in ('pending', 'paid', 'review', 'expired', 'cancelled')),
  constraint sinpe_payment_requests_paid_at_check
    check ((status = 'paid' and paid_at is not null) or (status <> 'paid'))
);

create index sinpe_payment_requests_match_idx
  on public.sinpe_payment_requests (company_id, amount, expires_at, created_at)
  where status = 'pending';

create table public.sinpe_payment_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  bank text,
  amount numeric(18, 2),
  payer_name text,
  payer_phone text,
  transaction_id text,
  transaction_at timestamptz,
  email_message_id text,
  raw_hash text not null unique,
  matched_request_id uuid,
  match_status text not null default 'unmatched',
  confidence integer not null default 0,
  parsed_data jsonb not null default '{}'::jsonb,
  processing_error text,
  created_at timestamptz not null default now(),
  constraint sinpe_payment_events_request_company_fkey
    foreign key (matched_request_id, company_id)
    references public.sinpe_payment_requests(id, company_id) on delete restrict,
  constraint sinpe_payment_events_match_status_check
    check (match_status in ('unmatched', 'matched', 'review', 'ignored')),
  constraint sinpe_payment_events_confidence_check check (confidence between 0 and 100),
  constraint sinpe_payment_events_raw_hash_check check (raw_hash ~ '^[a-f0-9]{64}$'),
  constraint sinpe_payment_events_parsed_data_check
    check (jsonb_typeof(parsed_data) = 'object')
);

create unique index sinpe_payment_events_company_message_id_key
  on public.sinpe_payment_events (company_id, email_message_id)
  where email_message_id is not null;
create index sinpe_payment_events_company_created_idx
  on public.sinpe_payment_events (company_id, created_at desc);

alter table public.sinpe_payment_accounts enable row level security;
alter table public.sinpe_payment_requests enable row level security;
alter table public.sinpe_payment_events enable row level security;

grant select, insert, update on public.sinpe_payment_accounts to authenticated;
grant select, insert, update on public.sinpe_payment_requests to authenticated;
grant select on public.sinpe_payment_events to authenticated;
grant select, insert, update on public.sinpe_payment_accounts to service_role;
grant select, insert, update on public.sinpe_payment_requests to service_role;
grant select, insert, update on public.sinpe_payment_events to service_role;

create policy "members read company SINPE accounts" on public.sinpe_payment_accounts
for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());
create policy "managers create company SINPE accounts" on public.sinpe_payment_accounts
for insert to authenticated
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));
create policy "managers update company SINPE accounts" on public.sinpe_payment_accounts
for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

create policy "members read company SINPE requests" on public.sinpe_payment_requests
for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());
create policy "operators create company SINPE requests" on public.sinpe_payment_requests
for insert to authenticated
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent']::text[]));
create policy "operators update company SINPE requests" on public.sinpe_payment_requests
for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent']::text[]))
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent']::text[]));

create policy "members read company SINPE events" on public.sinpe_payment_events
for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());

create or replace function public.record_sinpe_payment_event(
  target_company_id uuid,
  target_bank text,
  target_amount numeric,
  target_payer_name text,
  target_payer_phone text,
  target_transaction_id text,
  target_transaction_at timestamptz,
  target_email_message_id text,
  target_raw_hash text,
  target_confidence integer,
  target_parsed_data jsonb,
  target_processing_error text default null
)
returns table(event_id uuid, resulting_match_status text, duplicate boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_event_id uuid;
  existing_event_id uuid;
  existing_match_status text;
  candidate_ids uuid[];
  candidate_id uuid;
  resulting_confidence integer;
begin
  insert into public.sinpe_payment_events (
    company_id, bank, amount, payer_name, payer_phone, transaction_id,
    transaction_at, email_message_id, raw_hash, match_status, confidence,
    parsed_data, processing_error
  ) values (
    target_company_id, nullif(left(target_bank, 100), ''), target_amount,
    nullif(left(target_payer_name, 500), ''), nullif(left(target_payer_phone, 50), ''),
    nullif(left(target_transaction_id, 200), ''), target_transaction_at,
    nullif(left(target_email_message_id, 998), ''), target_raw_hash,
    case when target_processing_error is null and target_amount is not null
      then 'unmatched' else 'review' end,
    greatest(0, least(target_confidence, 100)),
    coalesce(target_parsed_data, '{}'::jsonb), left(target_processing_error, 500)
  )
  on conflict do nothing
  returning id into inserted_event_id;

  if inserted_event_id is null then
    select event.id, event.match_status
    into existing_event_id, existing_match_status
    from public.sinpe_payment_events as event
    where event.raw_hash = target_raw_hash
      or (
        target_email_message_id is not null
        and event.company_id = target_company_id
        and event.email_message_id = target_email_message_id
      )
    order by (event.raw_hash = target_raw_hash) desc
    limit 1;

    if existing_event_id is null then
      raise exception 'SINPE event conflict could not be resolved';
    end if;

    return query select existing_event_id, existing_match_status, true;
    return;
  end if;

  if target_processing_error is not null or target_amount is null then
    return query select inserted_event_id, 'review'::text, false;
    return;
  end if;

  select coalesce(array_agg(candidate.id), '{}'::uuid[])
  into candidate_ids
  from (
    select request.id
    from public.sinpe_payment_requests as request
    where request.company_id = target_company_id
      and request.status = 'pending'
      and (request.expires_at is null or request.expires_at > now())
      and request.amount = target_amount
    order by request.created_at
    for update
  ) as candidate;

  if cardinality(candidate_ids) = 1 then
    candidate_id := candidate_ids[1];
    select least(
      100,
      greatest(70, target_confidence)
      + case when target_payer_phone is not null and regexp_replace(request.payer_phone, '[^0-9]', '', 'g') = regexp_replace(target_payer_phone, '[^0-9]', '', 'g') then 20 else 0 end
      + case when target_payer_name is not null and lower(trim(request.payer_name)) = lower(trim(target_payer_name)) then 10 else 0 end
    )
    into resulting_confidence
    from public.sinpe_payment_requests as request
    where request.id = candidate_id;

    update public.sinpe_payment_requests
    set status = 'paid', paid_at = coalesce(target_transaction_at, now())
    where id = candidate_id and company_id = target_company_id;

    update public.sinpe_payment_events
    set matched_request_id = candidate_id,
        match_status = 'matched',
        confidence = resulting_confidence
    where id = inserted_event_id;

    return query select inserted_event_id, 'matched'::text, false;
  elsif cardinality(candidate_ids) > 1 then
    update public.sinpe_payment_requests
    set status = 'review'
    where company_id = target_company_id and id = any(candidate_ids);

    update public.sinpe_payment_events
    set match_status = 'review'
    where id = inserted_event_id;

    return query select inserted_event_id, 'review'::text, false;
  else
    return query select inserted_event_id, 'unmatched'::text, false;
  end if;
end;
$$;

revoke all on function public.record_sinpe_payment_event(
  uuid, text, numeric, text, text, text, timestamptz, text, text,
  integer, jsonb, text
) from public;
grant execute on function public.record_sinpe_payment_event(
  uuid, text, numeric, text, text, text, timestamptz, text, text,
  integer, jsonb, text
) to service_role;
