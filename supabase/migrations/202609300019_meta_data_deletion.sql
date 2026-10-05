alter table public.whatsapp_business_integrations
add column if not exists meta_user_id text;

create index if not exists whatsapp_business_integrations_meta_user_idx
on public.whatsapp_business_integrations (meta_user_id)
where meta_user_id is not null;

create table if not exists public.meta_data_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  confirmation_code text not null unique,
  status text not null default 'completed',
  integrations_removed integer not null default 0,
  requested_at timestamptz not null default now(),
  completed_at timestamptz not null default now(),
  constraint meta_data_deletion_requests_code_check check (confirmation_code ~ '^[a-f0-9]{32}$'),
  constraint meta_data_deletion_requests_status_check check (status in ('pending', 'completed', 'failed'))
);

alter table public.meta_data_deletion_requests enable row level security;
revoke all on public.meta_data_deletion_requests from anon, authenticated;
grant select, insert, update on public.meta_data_deletion_requests to service_role;

create or replace function public.complete_whatsapp_embedded_signup_with_user(
  target_company_id uuid,
  target_actor_id uuid,
  target_wabas jsonb,
  target_token_ciphertext text,
  target_token_iv text,
  target_token_auth_tag text,
  target_token_expires_at timestamptz,
  target_scopes jsonb,
  target_meta_user_id text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  connected_numbers integer;
begin
  if target_meta_user_id !~ '^[0-9]{5,40}$' then
    raise exception 'invalid_meta_user';
  end if;

  connected_numbers := public.complete_whatsapp_embedded_signup(
    target_company_id,
    target_actor_id,
    target_wabas,
    target_token_ciphertext,
    target_token_iv,
    target_token_auth_tag,
    target_token_expires_at,
    target_scopes
  );

  update public.whatsapp_business_integrations as integration
  set meta_user_id = target_meta_user_id,
      updated_at = now()
  where integration.company_id = target_company_id
    and integration.waba_id in (
      select value->>'id' from jsonb_array_elements(target_wabas)
    );

  return connected_numbers;
end;
$$;

create or replace function public.revoke_meta_user_integrations(target_meta_user_id text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  update public.whatsapp_numbers as whatsapp_number
  set active = false
  where exists (
    select 1
    from public.whatsapp_business_integrations as integration
    where integration.meta_user_id = target_meta_user_id
      and integration.company_id = whatsapp_number.company_id
      and integration.waba_id = whatsapp_number.waba_id
  );

  delete from public.whatsapp_business_integrations
  where meta_user_id = target_meta_user_id;
  get diagnostics removed = row_count;
  return removed;
end;
$$;

create or replace function public.process_meta_data_deletion(
  target_meta_user_id text,
  target_confirmation_code text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  if target_confirmation_code !~ '^[a-f0-9]{32}$' then
    raise exception 'invalid_confirmation_code';
  end if;

  removed := public.revoke_meta_user_integrations(target_meta_user_id);
  insert into public.meta_data_deletion_requests (
    confirmation_code,
    status,
    integrations_removed,
    completed_at
  ) values (
    target_confirmation_code,
    'completed',
    removed,
    now()
  );
  return removed;
end;
$$;

revoke all on function public.complete_whatsapp_embedded_signup_with_user(
  uuid, uuid, jsonb, text, text, text, timestamptz, jsonb, text
) from public;
revoke all on function public.revoke_meta_user_integrations(text) from public;
revoke all on function public.process_meta_data_deletion(text, text) from public;

grant execute on function public.complete_whatsapp_embedded_signup_with_user(
  uuid, uuid, jsonb, text, text, text, timestamptz, jsonb, text
) to service_role;
grant execute on function public.revoke_meta_user_integrations(text) to service_role;
grant execute on function public.process_meta_data_deletion(text, text) to service_role;