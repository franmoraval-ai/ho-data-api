create or replace function public.delete_contact_permanently(
  target_contact_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  contact_company_id uuid;
  contact_phone_number text;
  contact_archived_at timestamptz;
  deleted_conversations integer;
  deleted_leads integer;
  deleted_messages integer;
  deleted_notifications integer;
  deleted_webhook_events integer;
begin
  select contact.company_id, contact.phone_number, contact.archived_at
  into contact_company_id, contact_phone_number, contact_archived_at
  from public.contacts as contact
  where contact.id = target_contact_id;

  if contact_company_id is null or not public.has_company_role(
    contact_company_id,
    array['owner', 'admin']::text[]
  ) then
    raise exception 'not_authorized';
  end if;

  if contact_archived_at is null then
    raise exception 'contact_must_be_archived';
  end if;

  delete from public.notifications as notification
  using public.leads as lead
  where notification.lead_id = lead.id
    and lead.company_id = contact_company_id
    and lead.contact_id = target_contact_id;
  get diagnostics deleted_notifications = row_count;

  delete from public.messages
  where company_id = contact_company_id
    and contact_id = target_contact_id;
  get diagnostics deleted_messages = row_count;

  delete from public.leads
  where company_id = contact_company_id
    and contact_id = target_contact_id;
  get diagnostics deleted_leads = row_count;

  delete from public.conversations
  where company_id = contact_company_id
    and contact_id = target_contact_id;
  get diagnostics deleted_conversations = row_count;

  delete from public.webhook_events as event
  where coalesce(
      event.payload #>> '{entry,0,changes,0,value,messages,0,from}',
      event.payload #>> '{entry,0,changes,0,value,statuses,0,recipient_id}'
    ) = contact_phone_number
    and exists (
      select 1
      from public.whatsapp_numbers as whatsapp_number
      where whatsapp_number.company_id = contact_company_id
        and whatsapp_number.phone_number_id =
          event.payload #>> '{entry,0,changes,0,value,metadata,phone_number_id}'
    );
  get diagnostics deleted_webhook_events = row_count;

  delete from public.contacts
  where id = target_contact_id
    and company_id = contact_company_id;

  perform public.record_audit_event(
    contact_company_id,
    'contact.deleted',
    'contact',
    target_contact_id,
    jsonb_build_object(
      'conversations', deleted_conversations,
      'leads', deleted_leads,
      'messages', deleted_messages,
      'notifications', deleted_notifications,
      'webhook_events', deleted_webhook_events
    )
  );
end;
$$;

revoke all on function public.delete_contact_permanently(uuid) from public;
grant execute on function public.delete_contact_permanently(uuid) to authenticated;