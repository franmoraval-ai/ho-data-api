alter table public.leads
  add column archived_at timestamptz,
  add column archived_by uuid references auth.users(id) on delete set null;

create index leads_company_archived_updated_idx
  on public.leads (company_id, archived_at, updated_at desc);

create or replace function public.set_lead_archived(
  target_lead_id uuid,
  target_archived boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  lead_company_id uuid;
begin
  select lead.company_id
  into lead_company_id
  from public.leads as lead
  where lead.id = target_lead_id;

  if lead_company_id is null or not public.has_company_role(
    lead_company_id,
    array['owner', 'admin', 'manager', 'agent']::text[]
  ) then
    raise exception 'not_authorized';
  end if;

  update public.leads
  set archived_at = case when target_archived then now() else null end,
      archived_by = case when target_archived then (select auth.uid()) else null end,
      updated_at = now()
  where id = target_lead_id
    and company_id = lead_company_id;

  perform public.record_audit_event(
    lead_company_id,
    case when target_archived then 'lead.archived' else 'lead.restored' end,
    'lead',
    target_lead_id,
    jsonb_build_object('archived', target_archived)
  );
end;
$$;

revoke all on function public.set_lead_archived(uuid, boolean) from public;
grant execute on function public.set_lead_archived(uuid, boolean) to authenticated;