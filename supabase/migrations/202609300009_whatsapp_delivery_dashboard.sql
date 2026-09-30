create or replace function public.get_whatsapp_delivery_dashboard(
  target_company_id uuid,
  target_limit integer default 100
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
stable
as $$
declare
  result jsonb;
begin
  if not public.is_active_company_member(target_company_id)
    and not public.is_internal_operator() then
    raise exception 'not_authorized';
  end if;

  with delivery_counts as (
    select delivery.status, count(*)::integer as total
    from public.whatsapp_delivery_events as delivery
    where delivery.company_id = target_company_id
    group by delivery.status
  ),
  joined_records as (
    select
      coalesce(notification.id, delivery.id) as id,
      coalesce(notification.whatsapp_message_id, delivery.whatsapp_message_id) as whatsapp_message_id,
      notification.message_text,
      notification.supervisor_name,
      notification.recipient_name,
      case
        when notification.recipient_phone is null then null
        else concat(
          '*** ',
          right(regexp_replace(notification.recipient_phone, '\D', '', 'g'), 4)
        )
      end as recipient_phone_masked,
      notification.site,
      notification.category,
      notification.priority,
      notification.sent_at,
      delivery.status,
      delivery.status_at,
      delivery.error_code,
      delivery.error_message,
      whatsapp_number.label as number_label,
      coalesce(notification.sent_at, delivery.status_at) as activity_at
    from public.whatsapp_operational_notifications as notification
    full join public.whatsapp_delivery_events as delivery
      on delivery.company_id = notification.company_id
     and delivery.whatsapp_message_id = notification.whatsapp_message_id
    left join public.whatsapp_numbers as whatsapp_number
      on whatsapp_number.id = coalesce(
        notification.whatsapp_number_id,
        delivery.whatsapp_number_id
      )
    where coalesce(notification.company_id, delivery.company_id) = target_company_id
    order by activity_at desc
    limit greatest(1, least(target_limit, 500))
  )
  select jsonb_build_object(
    'counts', jsonb_build_object(
      'sent', coalesce((select total from delivery_counts where status = 'sent'), 0),
      'delivered', coalesce((select total from delivery_counts where status = 'delivered'), 0),
      'read', coalesce((select total from delivery_counts where status = 'read'), 0),
      'failed', coalesce((select total from delivery_counts where status = 'failed'), 0)
    ),
    'records', coalesce(
      (select jsonb_agg(to_jsonb(joined_records) order by activity_at desc) from joined_records),
      '[]'::jsonb
    )
  )
  into result;

  return result;
end;
$$;

revoke all on function public.get_whatsapp_delivery_dashboard(uuid, integer)
from public;

grant execute on function public.get_whatsapp_delivery_dashboard(uuid, integer)
to authenticated;