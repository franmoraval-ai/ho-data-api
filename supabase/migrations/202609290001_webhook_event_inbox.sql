create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  payload jsonb not null,
  status text not null default 'pending',
  attempts integer not null default 0,
  next_attempt_at timestamptz default now(),
  last_error text,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint webhook_events_status_check
    check (status in ('pending', 'processing', 'processed', 'failed', 'dead')),
  constraint webhook_events_attempts_check check (attempts >= 0),
  constraint webhook_events_payload_check check (jsonb_typeof(payload) = 'object')
);

create index webhook_events_retry_idx
  on public.webhook_events (next_attempt_at, created_at)
  where status in ('pending', 'failed');

alter table public.webhook_events enable row level security;

revoke all on public.webhook_events from anon, authenticated;
grant select, insert, update on public.webhook_events to service_role;

create or replace function public.claim_webhook_event(target_event_key text)
returns setof public.webhook_events
language sql
security definer
set search_path = ''
as $$
  update public.webhook_events
  set
    status = 'processing',
    attempts = attempts + 1,
    updated_at = now()
  where event_key = target_event_key
    and status in ('pending', 'failed')
    and attempts < 8
    and coalesce(next_attempt_at, now()) <= now()
  returning *;
$$;

create or replace function public.claim_pending_webhook_events(claim_limit integer default 10)
returns setof public.webhook_events
language sql
security definer
set search_path = ''
as $$
  with claimable as (
    select id
    from public.webhook_events
    where attempts < 8
      and (
        (
          status in ('pending', 'failed')
          and coalesce(next_attempt_at, now()) <= now()
        )
        or (
          status = 'processing'
          and updated_at <= now() - interval '5 minutes'
        )
      )
    order by created_at
    for update skip locked
    limit greatest(1, least(claim_limit, 50))
  )
  update public.webhook_events as event
  set
    status = 'processing',
    attempts = event.attempts + 1,
    updated_at = now()
  from claimable
  where event.id = claimable.id
  returning event.*;
$$;

create or replace function public.complete_webhook_event(
  target_event_key text,
  failure_message text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if failure_message is null then
    update public.webhook_events
    set
      status = 'processed',
      processed_at = now(),
      next_attempt_at = null,
      last_error = null,
      updated_at = now()
    where event_key = target_event_key
      and status = 'processing';
  else
    update public.webhook_events
    set
      status = case when attempts >= 8 then 'dead' else 'failed' end,
      next_attempt_at = case
        when attempts >= 8 then null
        else now() + make_interval(
          secs => least(3600, (30 * power(2, least(attempts - 1, 7)))::integer)
        )
      end,
      last_error = left(failure_message, 2000),
      updated_at = now()
    where event_key = target_event_key
      and status = 'processing';
  end if;
end;
$$;

revoke all on function public.claim_webhook_event(text) from public;
revoke all on function public.claim_pending_webhook_events(integer) from public;
revoke all on function public.complete_webhook_event(text, text) from public;

grant execute on function public.claim_webhook_event(text) to service_role;
grant execute on function public.claim_pending_webhook_events(integer) to service_role;
grant execute on function public.complete_webhook_event(text, text) to service_role;