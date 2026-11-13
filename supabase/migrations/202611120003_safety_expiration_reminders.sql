create table if not exists public.safety_expiration_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  checklist_id uuid references public.safety_checklists(id) on delete set null,
  point_id uuid references public.safety_points(id) on delete set null,
  item_name text not null,
  item_type text,
  serial_number text,
  expires_on date not null,
  remind_before_days integer not null default 30,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint safety_expiration_items_item_name_check check (char_length(trim(item_name)) between 2 and 200),
  constraint safety_expiration_items_item_type_check check (item_type is null or char_length(trim(item_type)) between 2 and 80),
  constraint safety_expiration_items_serial_check check (serial_number is null or char_length(trim(serial_number)) between 2 and 80),
  constraint safety_expiration_items_remind_before_days_check check (remind_before_days between 0 and 365)
);

create index if not exists safety_expiration_items_company_expiry_idx
  on public.safety_expiration_items (company_id, expires_on, active);

create index if not exists safety_expiration_items_checklist_idx
  on public.safety_expiration_items (checklist_id, expires_on);

create index if not exists safety_expiration_items_point_idx
  on public.safety_expiration_items (point_id, expires_on);

alter table public.safety_expiration_items enable row level security;

grant select, insert, update, delete on public.safety_expiration_items to authenticated;

drop policy if exists "members read company safety expiration items" on public.safety_expiration_items;
create policy "members read company safety expiration items" on public.safety_expiration_items
for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());

drop policy if exists "safety managers create company expiration items" on public.safety_expiration_items;
create policy "safety managers create company expiration items" on public.safety_expiration_items
for insert to authenticated
with check (
  public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[])
  and (
    checklist_id is null
    or exists (
      select 1
      from public.safety_checklists as checklist
      where checklist.id = checklist_id
        and checklist.company_id = company_id
    )
  )
  and (
    point_id is null
    or exists (
      select 1
      from public.safety_points as point
      where point.id = point_id
        and point.company_id = company_id
    )
  )
);

drop policy if exists "safety managers update company expiration items" on public.safety_expiration_items;
create policy "safety managers update company expiration items" on public.safety_expiration_items
for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (
  public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[])
  and (
    checklist_id is null
    or exists (
      select 1
      from public.safety_checklists as checklist
      where checklist.id = checklist_id
        and checklist.company_id = company_id
    )
  )
  and (
    point_id is null
    or exists (
      select 1
      from public.safety_points as point
      where point.id = point_id
        and point.company_id = company_id
    )
  )
);

drop policy if exists "safety managers delete company expiration items" on public.safety_expiration_items;
create policy "safety managers delete company expiration items" on public.safety_expiration_items
for delete to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));
