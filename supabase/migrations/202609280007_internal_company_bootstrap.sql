do $$
declare
  internal_company_id uuid;
  administrator_user_id uuid;
begin
  select company.id
  into internal_company_id
  from public.companies as company
  where lower(trim(company.name)) = 'ho seguridad';

  if internal_company_id is null then
    raise notice 'Skipping internal company bootstrap: HO Seguridad company not found';
    return;
  end if;

  update public.companies
  set is_internal = true
  where id = internal_company_id;

  select auth_user.id
  into administrator_user_id
  from auth.users as auth_user
  where lower(auth_user.email) = 'francisco@hodatalab.com';

  if administrator_user_id is null then
    raise notice 'Skipping internal company membership: administrator auth user not found';
    return;
  end if;

  insert into public.company_members (company_id, user_id, role, active)
  values (internal_company_id, administrator_user_id, 'owner', true)
  on conflict (company_id, user_id)
  do update set role = 'owner', active = true;
end;
$$;