alter table public.webhook_events
  add column reply_message_id text,
  add column reply_sent_at timestamptz;

create or replace function public.mark_webhook_reply_sent(
  target_event_key text,
  whatsapp_message_id text
)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.webhook_events
  set
    reply_message_id = whatsapp_message_id,
    reply_sent_at = now(),
    updated_at = now()
  where event_key = target_event_key
    and status = 'processing'
    and reply_message_id is null;
$$;

revoke all on function public.mark_webhook_reply_sent(text, text) from public;
grant execute on function public.mark_webhook_reply_sent(text, text) to service_role;