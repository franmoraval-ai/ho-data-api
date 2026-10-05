create or replace function public.record_sinpe_payment_event(
  target_company_id uuid,
  target_bank text,
  target_amount numeric,
  target_payer_name text,
  target_payer_phone text,
  target_request_reference text,
  target_transaction_id text,
  target_transaction_at timestamptz,
  target_email_message_id text,
  target_raw_hash text,
  target_confidence integer,
  target_parsed_data jsonb,
  target_processing_error text default null
)
returns table(event_id uuid, resulting_match_status text, duplicate boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_event_id uuid;
  existing_event_id uuid;
  existing_match_status text;
  candidate_ids uuid[];
  candidate_id uuid;
  resulting_confidence integer;
  was_duplicate boolean := false;
begin
  insert into public.sinpe_payment_events (
    company_id, bank, amount, payer_name, payer_phone, transaction_id,
    transaction_at, email_message_id, raw_hash, match_status, confidence,
    parsed_data, processing_error
  ) values (
    target_company_id, nullif(left(target_bank, 100), ''), target_amount,
    nullif(left(target_payer_name, 500), ''), nullif(left(target_payer_phone, 50), ''),
    nullif(left(target_transaction_id, 200), ''), target_transaction_at,
    nullif(left(target_email_message_id, 998), ''), target_raw_hash,
    case when target_processing_error is null and target_amount is not null
      then 'unmatched' else 'review' end,
    greatest(0, least(target_confidence, 100)),
    coalesce(target_parsed_data, '{}'::jsonb), left(target_processing_error, 500)
  )
  on conflict do nothing
  returning id into inserted_event_id;

  if inserted_event_id is null then
    select event.id, event.match_status
    into existing_event_id, existing_match_status
    from public.sinpe_payment_events as event
    where event.raw_hash = target_raw_hash
      or (
        target_email_message_id is not null
        and event.company_id = target_company_id
        and event.email_message_id = target_email_message_id
      )
    order by (event.raw_hash = target_raw_hash) desc
    limit 1;

    if existing_event_id is null then
      raise exception 'SINPE event conflict could not be resolved';
    end if;

    if existing_match_status <> 'review'
      or target_processing_error is not null
      or target_amount is null then
      return query select existing_event_id, existing_match_status, true;
      return;
    end if;

    update public.sinpe_payment_events
    set bank = nullif(left(target_bank, 100), ''),
        amount = target_amount,
        payer_name = nullif(left(target_payer_name, 500), ''),
        payer_phone = nullif(left(target_payer_phone, 50), ''),
        transaction_id = nullif(left(target_transaction_id, 200), ''),
        transaction_at = target_transaction_at,
        confidence = greatest(0, least(target_confidence, 100)),
        parsed_data = coalesce(target_parsed_data, '{}'::jsonb),
        processing_error = null,
        match_status = 'unmatched'
    where id = existing_event_id and company_id = target_company_id;

    inserted_event_id := existing_event_id;
    was_duplicate := true;
  end if;

  if target_processing_error is not null or target_amount is null then
    return query select inserted_event_id, 'review'::text, was_duplicate;
    return;
  end if;

  select coalesce(array_agg(candidate.id), '{}'::uuid[])
  into candidate_ids
  from (
    select request.id
    from public.sinpe_payment_requests as request
    where request.company_id = target_company_id
      and request.status = 'pending'
      and (request.expires_at is null or request.expires_at > now())
      and request.amount = target_amount
      and (
        target_request_reference is null
        or request.reference = target_request_reference
      )
    order by request.created_at
    for update
  ) as candidate;

  if cardinality(candidate_ids) = 1 then
    candidate_id := candidate_ids[1];
    select least(
      100,
      greatest(70, target_confidence)
      + case when target_request_reference is not null and request.reference = target_request_reference then 30 else 0 end
      + case when target_payer_phone is not null and regexp_replace(request.payer_phone, '[^0-9]', '', 'g') = regexp_replace(target_payer_phone, '[^0-9]', '', 'g') then 20 else 0 end
      + case when target_payer_name is not null and lower(trim(request.payer_name)) = lower(trim(target_payer_name)) then 10 else 0 end
    )
    into resulting_confidence
    from public.sinpe_payment_requests as request
    where request.id = candidate_id;

    update public.sinpe_payment_requests
    set status = 'paid', paid_at = coalesce(target_transaction_at, now())
    where id = candidate_id and company_id = target_company_id;

    update public.sinpe_payment_events
    set matched_request_id = candidate_id,
        match_status = 'matched',
        confidence = resulting_confidence
    where id = inserted_event_id;

    return query select inserted_event_id, 'matched'::text, was_duplicate;
  elsif cardinality(candidate_ids) > 1 then
    update public.sinpe_payment_requests
    set status = 'review'
    where company_id = target_company_id and id = any(candidate_ids);

    update public.sinpe_payment_events
    set match_status = 'review'
    where id = inserted_event_id;

    return query select inserted_event_id, 'review'::text, was_duplicate;
  else
    return query select inserted_event_id, 'unmatched'::text, was_duplicate;
  end if;
end;
$$;

drop function public.record_sinpe_payment_event(
  uuid, text, numeric, text, text, text, timestamptz, text, text,
  integer, jsonb, text
);

revoke all on function public.record_sinpe_payment_event(
  uuid, text, numeric, text, text, text, text, timestamptz, text, text,
  integer, jsonb, text
) from public;
grant execute on function public.record_sinpe_payment_event(
  uuid, text, numeric, text, text, text, text, timestamptz, text, text,
  integer, jsonb, text
) to service_role;