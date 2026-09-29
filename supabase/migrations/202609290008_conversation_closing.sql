create or replace function public.close_conversation(
  target_conversation_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  conversation_company_id uuid;
  conversation_was_active boolean;
begin
  select conversation.company_id, conversation.is_active
  into conversation_company_id, conversation_was_active
  from public.conversations as conversation
  where conversation.id = target_conversation_id;

  if conversation_company_id is null or not public.has_company_role(
    conversation_company_id,
    array['owner', 'admin', 'manager', 'agent']::text[]
  ) then
    raise exception 'not_authorized';
  end if;

  if conversation_was_active then
    update public.conversations
    set status = 'closed',
        is_active = false,
        closed_at = now(),
        updated_at = now()
    where id = target_conversation_id
      and company_id = conversation_company_id;

    perform public.record_audit_event(
      conversation_company_id,
      'conversation.closed',
      'conversation',
      target_conversation_id,
      jsonb_build_object('before', 'active', 'after', 'closed')
    );
  end if;
end;
$$;

revoke all on function public.close_conversation(uuid) from public;
grant execute on function public.close_conversation(uuid) to authenticated;