create table public.whatsapp_business_integrations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  waba_id text not null,
  waba_name text,
  token_ciphertext text not null,
  token_iv text not null,
  token_auth_tag text not null,
  token_expires_at timestamptz,
  scopes jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  connected_by uuid not null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, waba_id),
  constraint whatsapp_business_integrations_waba_check
    check (waba_id ~ '^[0-9]{5,30}$')
);

alter table public.whatsapp_business_integrations enable row level security;
revoke all on public.whatsapp_business_integrations from anon, authenticated;
grant select, insert, update on public.whatsapp_business_integrations to service_role;

create or replace function public.complete_whatsapp_embedded_signup(
  target_company_id uuid,
  target_actor_id uuid,
  target_wabas jsonb,
  target_token_ciphertext text,
  target_token_iv text,
  target_token_auth_tag text,
  target_token_expires_at timestamptz,
  target_scopes jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  waba jsonb;
  phone jsonb;
  existing_company_id uuid;
  connected_numbers integer := 0;
begin
  if jsonb_typeof(target_wabas) <> 'array' or jsonb_array_length(target_wabas) = 0 then
    raise exception 'no_whatsapp_assets';
  end if;

  if not exists (
    select 1 from public.companies
    where id = target_company_id and is_internal = false
  ) then
    raise exception 'invalid_company';
  end if;

  for waba in select value from jsonb_array_elements(target_wabas)
  loop
    if coalesce(waba->>'id', '') !~ '^[0-9]{5,30}$' then
      raise exception 'invalid_waba';
    end if;

    insert into public.whatsapp_business_integrations (
      company_id,
      waba_id,
      waba_name,
      token_ciphertext,
      token_iv,
      token_auth_tag,
      token_expires_at,
      scopes,
      active,
      connected_by,
      connected_at,
      updated_at
    ) values (
      target_company_id,
      waba->>'id',
      nullif(waba->>'name', ''),
      target_token_ciphertext,
      target_token_iv,
      target_token_auth_tag,
      target_token_expires_at,
      coalesce(target_scopes, '[]'::jsonb),
      true,
      target_actor_id,
      now(),
      now()
    )
    on conflict (company_id, waba_id) do update set
      waba_name = excluded.waba_name,
      token_ciphertext = excluded.token_ciphertext,
      token_iv = excluded.token_iv,
      token_auth_tag = excluded.token_auth_tag,
      token_expires_at = excluded.token_expires_at,
      scopes = excluded.scopes,
      active = true,
      connected_by = excluded.connected_by,
      connected_at = now(),
      updated_at = now();

    for phone in select value from jsonb_array_elements(coalesce(waba->'phones', '[]'::jsonb))
    loop
      if coalesce(phone->>'id', '') !~ '^[0-9]{5,30}$' then
        raise exception 'invalid_phone_number';
      end if;

      select company_id into existing_company_id
      from public.whatsapp_numbers
      where phone_number_id = phone->>'id';

      if existing_company_id is not null and existing_company_id <> target_company_id then
        raise exception 'phone_number_already_assigned';
      end if;

      insert into public.whatsapp_numbers (
        company_id,
        phone_number_id,
        waba_id,
        label,
        active,
        mode
      ) values (
        target_company_id,
        phone->>'id',
        waba->>'id',
        coalesce(nullif(phone->>'verified_name', ''), nullif(phone->>'display_phone_number', '')),
        true,
        'commercial'
      )
      on conflict (phone_number_id) do update set
        waba_id = excluded.waba_id,
        label = excluded.label,
        active = true;

      connected_numbers := connected_numbers + 1;
    end loop;
  end loop;

  insert into public.audit_events (
    company_id,
    actor_id,
    action,
    resource_type,
    details
  ) values (
    target_company_id,
    target_actor_id,
    'whatsapp.embedded_signup_completed',
    'company',
    jsonb_build_object('waba_count', jsonb_array_length(target_wabas), 'phone_count', connected_numbers)
  );

  return connected_numbers;
end;
$$;

revoke all on function public.complete_whatsapp_embedded_signup(
  uuid, uuid, jsonb, text, text, text, timestamptz, jsonb
) from public;

grant execute on function public.complete_whatsapp_embedded_signup(
  uuid, uuid, jsonb, text, text, text, timestamptz, jsonb
) to service_role;