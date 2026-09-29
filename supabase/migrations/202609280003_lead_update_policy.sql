create or replace function public.has_company_role(
  target_company_id uuid,
  allowed_roles text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.company_members as membership
    where membership.company_id = target_company_id
      and membership.user_id = (select auth.uid())
      and membership.active = true
      and membership.role::text = any(allowed_roles)
  );
$$;

revoke all on function public.has_company_role(uuid, text[]) from public;
grant execute on function public.has_company_role(uuid, text[]) to authenticated;

grant update on public.leads to authenticated;

drop policy if exists "commercial roles update company leads" on public.leads;
create policy "commercial roles update company leads"
on public.leads
for update
to authenticated
using (
  public.has_company_role(
    company_id,
    array['owner', 'admin', 'manager', 'agent']::text[]
  )
)
with check (
  public.has_company_role(
    company_id,
    array['owner', 'admin', 'manager', 'agent']::text[]
  )
);