do $$
declare
  delivery record;
begin
  for delivery in
    select
      change.value #>> '{value,metadata,phone_number_id}' as phone_number_id,
      status.value ->> 'id' as message_id,
      status.value ->> 'status' as delivery_status,
      to_timestamp((status.value ->> 'timestamp')::double precision) as status_at,
      case
        when (status.value #>> '{errors,0,code}') ~ '^\d+$'
          then (status.value #>> '{errors,0,code}')::integer
        else null
      end as error_code,
      coalesce(
        status.value #>> '{errors,0,message}',
        status.value #>> '{errors,0,title}',
        status.value #>> '{errors,0,error_data,details}'
      ) as error_message
    from public.webhook_events as event
    cross join lateral jsonb_array_elements(
      coalesce(event.payload -> 'entry', '[]'::jsonb)
    ) as entry(value)
    cross join lateral jsonb_array_elements(
      coalesce(entry.value -> 'changes', '[]'::jsonb)
    ) as change(value)
    cross join lateral jsonb_array_elements(
      coalesce(change.value #> '{value,statuses}', '[]'::jsonb)
    ) as status(value)
    where change.value #>> '{value,metadata,phone_number_id}' is not null
      and status.value ->> 'id' is not null
      and status.value ->> 'status' in ('sent', 'delivered', 'read', 'failed')
      and status.value ->> 'timestamp' ~ '^\d+$'
  loop
    perform public.record_whatsapp_delivery_status(
      delivery.phone_number_id,
      delivery.message_id,
      delivery.delivery_status,
      delivery.status_at,
      delivery.error_code,
      delivery.error_message
    );
  end loop;
end;
$$;