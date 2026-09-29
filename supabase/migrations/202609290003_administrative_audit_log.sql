create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  actor_id uuid not null,
  action text not null,
  resource_type text not null,
  resource_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_events_company_created_idx
  on public.audit_events (company_id, created_at desc);

alter table public.audit_events enable row level security;

create policy audit_events_select_managers
on public.audit_events
for select
to authenticated
using (
  public.has_company_role(
    company_id,
    array['owner', 'admin']::text[]
  )
);

revoke all on table public.audit_events from anon, authenticated;
grant select on table public.audit_events to authenticated;

create or replace function public.record_audit_event(
  target_company_id uuid,
  target_action text,
  target_resource_type text,
  target_resource_id uuid,
  target_details jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_events (
    company_id,
    actor_id,
    action,
    resource_type,
    resource_id,
    details
  )
  values (
    target_company_id,
    (select auth.uid()),
    target_action,
    target_resource_type,
    target_resource_id,
    coalesce(target_details, '{}'::jsonb)
  );
$$;

revoke all on function public.record_audit_event(uuid, text, text, uuid, jsonb)
  from public, anon, authenticated;

create or replace function public.add_company_member(
  target_company_id uuid,
  target_user_id uuid,
  target_role text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_role text;
  previous_role text;
  previous_active boolean;
begin
  select membership.role::text
  into caller_role
  from public.company_members as membership
  where membership.company_id = target_company_id
    and membership.user_id = (select auth.uid())
    and membership.active = true
    and membership.role::text in ('owner', 'admin');

  if caller_role is null then
    raise exception 'not_authorized';
  end if;
  if target_role not in ('owner', 'admin', 'manager', 'agent', 'viewer') then
    raise exception 'invalid_role';
  end if;
  if target_role = 'owner' and caller_role <> 'owner' then
    raise exception 'owner_required';
  end if;

  select membership.role::text, membership.active
  into previous_role, previous_active
  from public.company_members as membership
  where membership.company_id = target_company_id
    and membership.user_id = target_user_id;

  insert into public.company_members (company_id, user_id, role, active)
  values (target_company_id, target_user_id, target_role, true)
  on conflict (company_id, user_id)
  do update set role = excluded.role, active = true;

  perform public.record_audit_event(
    target_company_id,
    'company_member.upserted',
    'company_member',
    target_user_id,
    jsonb_build_object(
      'before', jsonb_build_object('role', previous_role, 'active', previous_active),
      'after', jsonb_build_object('role', target_role, 'active', true)
    )
  );
end;
$$;

create or replace function public.update_company_member_access(
  target_company_id uuid,
  target_user_id uuid,
  target_role text,
  target_active boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_role text;
  current_role text;
  current_active boolean;
  active_owner_count integer;
begin
  select membership.role::text
  into caller_role
  from public.company_members as membership
  where membership.company_id = target_company_id
    and membership.user_id = (select auth.uid())
    and membership.active = true
    and membership.role::text in ('owner', 'admin');

  select membership.role::text, membership.active
  into current_role, current_active
  from public.company_members as membership
  where membership.company_id = target_company_id
    and membership.user_id = target_user_id;

  if caller_role is null or current_role is null then
    raise exception 'not_authorized';
  end if;
  if target_role not in ('owner', 'admin', 'manager', 'agent', 'viewer') then
    raise exception 'invalid_role';
  end if;
  if (current_role = 'owner' or target_role = 'owner') and caller_role <> 'owner' then
    raise exception 'owner_required';
  end if;

  if current_role = 'owner' and (target_role <> 'owner' or target_active = false) then
    select count(*)
    into active_owner_count
    from public.company_members as membership
    where membership.company_id = target_company_id
      and membership.role::text = 'owner'
      and membership.active = true;

    if active_owner_count <= 1 then
      raise exception 'last_owner_required';
    end if;
  end if;

  update public.company_members
  set role = target_role, active = target_active
  where company_id = target_company_id
    and user_id = target_user_id;

  perform public.record_audit_event(
    target_company_id,
    'company_member.access_updated',
    'company_member',
    target_user_id,
    jsonb_build_object(
      'before', jsonb_build_object('role', current_role, 'active', current_active),
      'after', jsonb_build_object('role', target_role, 'active', target_active)
    )
  );
end;
$$;

revoke all on function public.add_company_member(uuid, uuid, text) from public;
revoke all on function public.update_company_member_access(uuid, uuid, text, boolean) from public;
grant execute on function public.add_company_member(uuid, uuid, text) to authenticated;
grant execute on function public.update_company_member_access(uuid, uuid, text, boolean) to authenticated;