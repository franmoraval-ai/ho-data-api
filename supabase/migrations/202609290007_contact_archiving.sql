alter table public.contacts
  add column archived_at timestamptz,
  add column archived_by uuid references auth.users(id) on delete set null;

create index contacts_company_archived_updated_idx
  on public.contacts (company_id, archived_at, updated_at desc);

create or replace function public.set_contact_archived(
  target_contact_id uuid,
  target_archived boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  contact_company_id uuid;
begin
  select contact.company_id
  into contact_company_id
  from public.contacts as contact
  where contact.id = target_contact_id;

  if contact_company_id is null or not public.has_company_role(
    contact_company_id,
    array['owner', 'admin', 'manager', 'agent']::text[]
  ) then
    raise exception 'not_authorized';
  end if;

  update public.contacts
  set archived_at = case when target_archived then now() else null end,
      archived_by = case when target_archived then (select auth.uid()) else null end,
      updated_at = now()
  where id = target_contact_id
    and company_id = contact_company_id;

  perform public.record_audit_event(
    contact_company_id,
    case when target_archived then 'contact.archived' else 'contact.restored' end,
    'contact',
    target_contact_id,
    jsonb_build_object('archived', target_archived)
  );
end;
$$;

revoke all on function public.set_contact_archived(uuid, boolean) from public;
grant execute on function public.set_contact_archived(uuid, boolean) to authenticated;