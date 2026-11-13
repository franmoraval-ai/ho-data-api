update public.safety_expiration_items as reminder
set checklist_id = point.checklist_id,
    updated_at = now()
from public.safety_points as point
where reminder.checklist_id is null
  and reminder.point_id = point.id
  and point.checklist_id is not null;

do $$
begin
  alter table public.safety_expiration_items
    add constraint safety_expiration_items_checklist_required
    check (checklist_id is not null) not valid;
exception
  when duplicate_object then null;
end
$$;

drop policy if exists "safety managers create company expiration items" on public.safety_expiration_items;
create policy "safety managers create company expiration items" on public.safety_expiration_items
for insert to authenticated
with check (
  public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[])
  and checklist_id is not null
  and exists (
    select 1
    from public.safety_checklists as checklist
    where checklist.id = checklist_id
      and checklist.company_id = company_id
  )
  and (
    point_id is null
    or exists (
      select 1
      from public.safety_points as point
      where point.id = point_id
        and point.company_id = company_id
        and (point.checklist_id is null or point.checklist_id = checklist_id)
    )
  )
);

drop policy if exists "safety managers update company expiration items" on public.safety_expiration_items;
create policy "safety managers update company expiration items" on public.safety_expiration_items
for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (
  public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[])
  and checklist_id is not null
  and exists (
    select 1
    from public.safety_checklists as checklist
    where checklist.id = checklist_id
      and checklist.company_id = company_id
  )
  and (
    point_id is null
    or exists (
      select 1
      from public.safety_points as point
      where point.id = point_id
        and point.company_id = company_id
        and (point.checklist_id is null or point.checklist_id = checklist_id)
    )
  )
);
