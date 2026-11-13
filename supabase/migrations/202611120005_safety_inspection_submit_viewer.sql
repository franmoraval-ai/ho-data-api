drop policy if exists "safety operators create company inspections" on public.safety_inspections;
create policy "safety operators create company inspections" on public.safety_inspections
for insert to authenticated
with check (
  public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent', 'viewer']::text[])
  and exists (
    select 1
    from public.safety_points as point
    where point.id = point_id
      and point.company_id = company_id
  )
  and (
    checklist_id is null
    or exists (
      select 1
      from public.safety_checklists as checklist
      where checklist.id = checklist_id
        and checklist.company_id = company_id
    )
  )
);

drop policy if exists "safety operators update company inspections" on public.safety_inspections;
create policy "safety operators update company inspections" on public.safety_inspections
for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent', 'viewer']::text[]))
with check (
  public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent', 'viewer']::text[])
  and exists (
    select 1
    from public.safety_points as point
    where point.id = point_id
      and point.company_id = company_id
  )
  and (
    checklist_id is null
    or exists (
      select 1
      from public.safety_checklists as checklist
      where checklist.id = checklist_id
        and checklist.company_id = company_id
    )
  )
);

drop policy if exists "safety operators create company inspection answers" on public.safety_inspection_answers;
create policy "safety operators create company inspection answers" on public.safety_inspection_answers
for insert to authenticated
with check (
  public.has_company_role(public.safety_inspection_answers.company_id, array['owner', 'admin', 'manager', 'agent', 'viewer']::text[])
  and exists (
    select 1
    from public.safety_inspections as inspection
    where inspection.id = public.safety_inspection_answers.inspection_id
      and inspection.company_id = public.safety_inspection_answers.company_id
  )
  and (
    public.safety_inspection_answers.checklist_item_id is null
    or exists (
      select 1
      from public.safety_checklist_items as item
      left join public.safety_inspections as inspection
        on inspection.id = public.safety_inspection_answers.inspection_id
      where item.id = public.safety_inspection_answers.checklist_item_id
        and item.company_id = public.safety_inspection_answers.company_id
        and (
          inspection.checklist_id is null
          or item.checklist_id = inspection.checklist_id
        )
    )
  )
);

drop policy if exists "safety operators update company inspection answers" on public.safety_inspection_answers;
create policy "safety operators update company inspection answers" on public.safety_inspection_answers
for update to authenticated
using (public.has_company_role(public.safety_inspection_answers.company_id, array['owner', 'admin', 'manager', 'agent', 'viewer']::text[]))
with check (
  public.has_company_role(public.safety_inspection_answers.company_id, array['owner', 'admin', 'manager', 'agent', 'viewer']::text[])
  and exists (
    select 1
    from public.safety_inspections as inspection
    where inspection.id = public.safety_inspection_answers.inspection_id
      and inspection.company_id = public.safety_inspection_answers.company_id
  )
  and (
    public.safety_inspection_answers.checklist_item_id is null
    or exists (
      select 1
      from public.safety_checklist_items as item
      left join public.safety_inspections as inspection
        on inspection.id = public.safety_inspection_answers.inspection_id
      where item.id = public.safety_inspection_answers.checklist_item_id
        and item.company_id = public.safety_inspection_answers.company_id
        and (
          inspection.checklist_id is null
          or item.checklist_id = inspection.checklist_id
        )
    )
  )
);
