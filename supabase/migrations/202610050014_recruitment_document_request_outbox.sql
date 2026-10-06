create table public.recruitment_document_request_outbox (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  application_id uuid not null,
  status text not null default 'pending',
  attempts integer not null default 0,
  next_attempt_at timestamptz default now(),
  whatsapp_message_id text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recruitment_document_request_outbox_application_fkey
    foreign key (application_id, company_id)
    references public.recruitment_job_applications(id, company_id) on delete cascade,
  constraint recruitment_document_request_outbox_application_key
    unique (company_id, application_id),
  constraint recruitment_document_request_outbox_status_check
    check (status in ('pending', 'processing', 'sent', 'failed', 'dead')),
  constraint recruitment_document_request_outbox_attempts_check check (attempts >= 0)
);

create index recruitment_document_request_outbox_pending_idx
on public.recruitment_document_request_outbox (next_attempt_at, created_at)
where status in ('pending', 'failed');

alter table public.recruitment_document_request_outbox enable row level security;
revoke all on public.recruitment_document_request_outbox from public, anon, authenticated;
grant select, insert, update on public.recruitment_document_request_outbox to service_role;

create or replace function public.enqueue_recruitment_document_request(
  target_company_id uuid,
  target_application_id uuid
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  outbox_id uuid;
begin
  if not public.has_company_role(target_company_id, array['owner', 'admin', 'manager']::text[]) then
    raise exception 'not_authorized';
  end if;
  if not exists (
    select 1 from public.recruitment_job_applications
    where id = target_application_id and company_id = target_company_id
      and document_request_sent_at is null
  ) then raise exception 'application_not_available'; end if;
  if not exists (
    select 1 from public.recruitment_document_requirements
    where application_id = target_application_id and company_id = target_company_id
      and status = 'pending'
  ) then raise exception 'no_pending_documents'; end if;

  insert into public.recruitment_document_request_outbox (company_id, application_id)
  values (target_company_id, target_application_id)
  on conflict (company_id, application_id) do update set
    status = case
      when recruitment_document_request_outbox.status = 'sent' then 'sent'
      else 'pending'
    end,
    next_attempt_at = case
      when recruitment_document_request_outbox.status = 'sent' then null
      else now()
    end,
    last_error = case
      when recruitment_document_request_outbox.status = 'sent' then recruitment_document_request_outbox.last_error
      else null
    end,
    updated_at = now()
  returning id into outbox_id;
  return outbox_id;
end;
$$;

create or replace function public.claim_recruitment_document_requests(claim_limit integer default 10)
returns setof public.recruitment_document_request_outbox
language sql security definer set search_path = '' as $$
  with claimable as (
    select id
    from public.recruitment_document_request_outbox
    where attempts < 8
      and (
        (status in ('pending', 'failed') and coalesce(next_attempt_at, now()) <= now())
        or (status = 'processing' and updated_at <= now() - interval '5 minutes')
      )
    order by created_at
    for update skip locked
    limit greatest(1, least(claim_limit, 50))
  )
  update public.recruitment_document_request_outbox as request
  set status = 'processing', attempts = request.attempts + 1, updated_at = now()
  from claimable
  where request.id = claimable.id
  returning request.*;
$$;

create or replace function public.complete_recruitment_document_request(
  target_id uuid,
  failure_message text default null
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.recruitment_document_request_outbox
  set status = case
        when failure_message is null then 'sent'
        when attempts >= 8 then 'dead'
        else 'failed'
      end,
      next_attempt_at = case
        when failure_message is null or attempts >= 8 then null
        else now() + make_interval(secs => least(3600, 30 * power(2, least(attempts - 1, 7))::integer))
      end,
      last_error = case when failure_message is null then null else left(failure_message, 2000) end,
      updated_at = now()
  where id = target_id and status = 'processing';
end;
$$;

revoke all on function public.enqueue_recruitment_document_request(uuid, uuid) from public;
grant execute on function public.enqueue_recruitment_document_request(uuid, uuid) to authenticated;
revoke all on function public.claim_recruitment_document_requests(integer) from public, anon, authenticated;
grant execute on function public.claim_recruitment_document_requests(integer) to service_role;
revoke all on function public.complete_recruitment_document_request(uuid, text) from public, anon, authenticated;
grant execute on function public.complete_recruitment_document_request(uuid, text) to service_role;