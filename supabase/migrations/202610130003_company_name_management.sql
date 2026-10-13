create or replace function public.update_company_name(
  target_company_id uuid,
  target_name text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_name text;
  normalized_name text := btrim(target_name);
begin
  if not public.has_company_role(
    target_company_id,
    array['owner', 'admin']::text[]
  ) then
    raise exception 'not_authorized';
  end if;

  if char_length(normalized_name) < 2 or char_length(normalized_name) > 120 then
    raise exception 'invalid_company_name';
  end if;

  select company.name
  into previous_name
  from public.companies as company
  where company.id = target_company_id
  for update;

  if previous_name is null then
    raise exception 'company_not_found';
  end if;

  update public.companies
  set name = normalized_name
  where id = target_company_id;

  perform public.record_audit_event(
    target_company_id,
    'company.name_updated',
    'company',
    target_company_id,
    jsonb_build_object(
      'before', jsonb_build_object('name', previous_name),
      'after', jsonb_build_object('name', normalized_name)
    )
  );
end;
$$;

revoke all on function public.update_company_name(uuid, text)
  from public, anon;
grant execute on function public.update_company_name(uuid, text)
  to authenticated;
