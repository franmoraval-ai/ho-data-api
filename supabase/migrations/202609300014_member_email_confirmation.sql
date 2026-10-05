drop function if exists public.get_company_member_directory(uuid);

create function public.get_company_member_directory(
  target_company_id uuid
)
returns table (
  user_id uuid,
  email text,
  display_name text,
  role text,
  active boolean,
  email_confirmed boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    membership.user_id,
    auth_user.email::text,
    nullif(trim(auth_user.raw_user_meta_data ->> 'full_name'), '') as display_name,
    membership.role::text,
    membership.active,
    auth_user.email_confirmed_at is not null as email_confirmed
  from public.company_members as membership
  inner join auth.users as auth_user
    on auth_user.id = membership.user_id
  where membership.company_id = target_company_id
    and public.has_company_role(
      target_company_id,
      array['owner', 'admin']::text[]
    )
  order by membership.active desc, auth_user.email;
$$;

revoke all on function public.get_company_member_directory(uuid) from public, anon;
grant execute on function public.get_company_member_directory(uuid) to authenticated;