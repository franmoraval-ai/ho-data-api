create or replace function public.delete_notification(
  target_notification_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  notification_company_id uuid;
  notification_channel text;
  notification_status text;
begin
  select notification.company_id, notification.channel, notification.status
  into notification_company_id, notification_channel, notification_status
  from public.notifications as notification
  where notification.id = target_notification_id;

  if notification_company_id is null or not public.has_company_role(
    notification_company_id,
    array['owner', 'admin']::text[]
  ) then
    raise exception 'not_authorized';
  end if;

  delete from public.notifications
  where id = target_notification_id
    and company_id = notification_company_id;

  perform public.record_audit_event(
    notification_company_id,
    'notification.deleted',
    'notification',
    target_notification_id,
    jsonb_build_object(
      'channel', notification_channel,
      'status', notification_status
    )
  );
end;
$$;

revoke all on function public.delete_notification(uuid) from public;
grant execute on function public.delete_notification(uuid) to authenticated;