create or replace function public.get_conversation_attention(
  target_company_id uuid,
  target_conversation_ids uuid[]
)
returns table (
  conversation_id uuid,
  last_direction text,
  message_at timestamptz,
  wait_minutes integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select distinct on (message.conversation_id)
    message.conversation_id,
    message.direction as last_direction,
    message.created_at as message_at,
    greatest(0, floor(extract(epoch from (current_timestamp - message.created_at)) / 60)::integer) as wait_minutes
  from public.messages as message
  where message.company_id = target_company_id
    and message.conversation_id = any(coalesce(target_conversation_ids, array[]::uuid[]))
  order by message.conversation_id, message.created_at desc;
$$;

revoke all on function public.get_conversation_attention(uuid, uuid[]) from public;
grant execute on function public.get_conversation_attention(uuid, uuid[]) to authenticated;