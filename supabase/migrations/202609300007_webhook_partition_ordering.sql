alter table public.webhook_events
add column if not exists partition_key text not null default 'webhook:unclassified';

alter table public.webhook_events
add column if not exists sequence_id bigint generated always as identity;

create index if not exists webhook_events_partition_status_idx
on public.webhook_events (partition_key, status, sequence_id);

create or replace function public.claim_webhook_event(target_event_key text)
returns setof public.webhook_events
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_partition_key text;
begin
  select event.partition_key
  into target_partition_key
  from public.webhook_events as event
  where event.event_key = target_event_key;

  if target_partition_key is null then
    return;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(target_partition_key, 0));

  return query
  update public.webhook_events as event
  set
    status = 'processing',
    attempts = event.attempts + 1,
    updated_at = now()
  where event.event_key = target_event_key
    and event.status in ('pending', 'failed')
    and event.attempts < 8
    and coalesce(event.next_attempt_at, now()) <= now()
    and not exists (
      select 1
      from public.webhook_events as active
      where active.partition_key = event.partition_key
        and active.status = 'processing'
        and active.id <> event.id
    )
    and not exists (
      select 1
      from public.webhook_events as earlier
      where earlier.partition_key = event.partition_key
        and earlier.sequence_id < event.sequence_id
        and earlier.status in ('pending', 'failed', 'processing')
        and earlier.attempts < 8
    )
  returning event.*;
end;
$$;

create or replace function public.claim_pending_webhook_events(claim_limit integer default 10)
returns setof public.webhook_events
language sql
security definer
set search_path = ''
as $$
  with claimable as (
    select event.id
    from public.webhook_events as event
    where event.attempts < 8
      and (
        (
          event.status in ('pending', 'failed')
          and coalesce(event.next_attempt_at, now()) <= now()
        )
        or (
          event.status = 'processing'
          and event.updated_at <= now() - interval '5 minutes'
        )
      )
      and not exists (
        select 1
        from public.webhook_events as active
        where active.partition_key = event.partition_key
          and active.status = 'processing'
          and active.updated_at > now() - interval '5 minutes'
          and active.id <> event.id
      )
      and not exists (
        select 1
        from public.webhook_events as earlier
        where earlier.partition_key = event.partition_key
          and earlier.sequence_id < event.sequence_id
          and earlier.status in ('pending', 'failed', 'processing')
          and earlier.attempts < 8
      )
    order by event.sequence_id
    for update of event skip locked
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