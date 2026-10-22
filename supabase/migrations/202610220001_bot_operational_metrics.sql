create or replace function public.get_bot_operational_metrics(
  target_company_id uuid,
  target_whatsapp_number_id uuid
)
returns table (
  inbound_messages bigint,
  outbound_messages bigint,
  active_conversations bigint,
  answered_conversations bigint,
  average_response_seconds numeric,
  completed_recruitment_sessions bigint
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.role()) <> 'service_role'
    and not public.has_company_role(
      target_company_id,
      array['owner', 'admin', 'manager']::text[]
    ) then
    raise exception 'not_authorized';
  end if;

  if not exists (
    select 1
    from public.whatsapp_numbers as number
    where number.id = target_whatsapp_number_id
      and number.company_id = target_company_id
  ) then
    raise exception 'whatsapp_number_not_found';
  end if;

  return query
  with recent_messages as (
    select message.id, message.conversation_id, message.direction, message.created_at
    from public.messages as message
    join public.conversations as conversation
      on conversation.id = message.conversation_id
     and conversation.company_id = target_company_id
     and conversation.whatsapp_number_id = target_whatsapp_number_id
    where message.company_id = target_company_id
      and message.created_at >= now() - interval '7 days'
  ),
  active as (
    select distinct message.conversation_id
    from recent_messages as message
  ),
  responses as (
    select inbound.conversation_id,
      extract(epoch from min(outbound.created_at) - inbound.created_at) as response_seconds
    from recent_messages as inbound
    join recent_messages as outbound
      on outbound.conversation_id = inbound.conversation_id
     and outbound.direction = 'outbound'
     and outbound.created_at >= inbound.created_at
    where inbound.direction = 'inbound'
    group by inbound.id, inbound.conversation_id, inbound.created_at
  ),
  answered as (
    select distinct response.conversation_id from responses as response
  )
  select
    count(*) filter (where message.direction = 'inbound')::bigint,
    count(*) filter (where message.direction = 'outbound')::bigint,
    (select count(*) from active)::bigint,
    (select count(*) from answered)::bigint,
    coalesce((select round(avg(response.response_seconds), 1) from responses as response), 0),
    (
      select count(*)
      from public.recruitment_whatsapp_sessions as session
      join public.conversations as conversation
        on conversation.id = session.conversation_id
       and conversation.company_id = target_company_id
       and conversation.whatsapp_number_id = target_whatsapp_number_id
      where session.company_id = target_company_id
        and session.step = 'complete'
        and session.updated_at >= now() - interval '7 days'
    )::bigint
  from recent_messages as message;
end;
$$;

revoke all on function public.get_bot_operational_metrics(uuid, uuid) from public, anon;
grant execute on function public.get_bot_operational_metrics(uuid, uuid) to authenticated, service_role;
