create table if not exists public.safety_checklists (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  title text not null,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint safety_checklists_title_check check (char_length(trim(title)) between 3 and 160)
);

create index if not exists safety_checklists_company_active_idx
  on public.safety_checklists (company_id, active, created_at desc);

create table if not exists public.safety_checklist_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  checklist_id uuid not null references public.safety_checklists(id) on delete cascade,
  prompt text not null,
  position integer not null default 0,
  required boolean not null default true,
  response_type text not null default 'pass_fail_na',
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint safety_checklist_items_position_check check (position >= 0),
  constraint safety_checklist_items_response_type_check check (response_type in ('pass_fail_na', 'text', 'number')),
  constraint safety_checklist_items_config_check check (jsonb_typeof(config) = 'object'),
  constraint safety_checklist_items_company_checklist_position_key unique (company_id, checklist_id, position)
);

create index if not exists safety_checklist_items_checklist_idx
  on public.safety_checklist_items (checklist_id, position, created_at);

create table if not exists public.safety_points (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  checklist_id uuid references public.safety_checklists(id) on delete set null,
  name text not null,
  code text not null,
  location text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint safety_points_name_check check (char_length(trim(name)) between 2 and 160),
  constraint safety_points_code_check check (code ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint safety_points_company_code_key unique (company_id, code)
);

create index if not exists safety_points_company_active_idx
  on public.safety_points (company_id, active, created_at desc);

create table if not exists public.safety_inspections (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  point_id uuid not null references public.safety_points(id) on delete restrict,
  checklist_id uuid references public.safety_checklists(id) on delete set null,
  inspector_user_id uuid references auth.users(id) on delete set null,
  status text not null default 'completed',
  result text not null default 'pass',
  notes text,
  inspected_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint safety_inspections_status_check check (status in ('draft', 'completed')),
  constraint safety_inspections_result_check check (result in ('pass', 'fail', 'mixed', 'na')),
  constraint safety_inspections_metadata_check check (jsonb_typeof(metadata) = 'object')
);

create index if not exists safety_inspections_company_time_idx
  on public.safety_inspections (company_id, inspected_at desc);
create index if not exists safety_inspections_point_idx
  on public.safety_inspections (point_id, inspected_at desc);

create table if not exists public.safety_inspection_answers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  inspection_id uuid not null references public.safety_inspections(id) on delete cascade,
  checklist_item_id uuid references public.safety_checklist_items(id) on delete set null,
  response text not null,
  note text,
  value_text text,
  value_number numeric,
  created_at timestamptz not null default now(),
  constraint safety_inspection_answers_response_check check (response in ('pass', 'fail', 'na')),
  constraint safety_inspection_answers_value_check check (
    (value_text is null and value_number is null)
    or (value_text is not null and value_number is null)
    or (value_text is null and value_number is not null)
  )
);

create unique index if not exists safety_inspection_answers_unique_item_idx
  on public.safety_inspection_answers (inspection_id, checklist_item_id)
  where checklist_item_id is not null;
create index if not exists safety_inspection_answers_inspection_idx
  on public.safety_inspection_answers (inspection_id, created_at);

create table if not exists public.safety_employees (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  employee_code text,
  full_name text not null,
  position text,
  email text,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint safety_employees_name_check check (char_length(trim(full_name)) between 2 and 200),
  constraint safety_employees_status_check check (status in ('active', 'inactive'))
);

create unique index if not exists safety_employees_company_code_key
  on public.safety_employees (company_id, employee_code)
  where employee_code is not null;
create index if not exists safety_employees_company_status_idx
  on public.safety_employees (company_id, status, created_at desc);

create table if not exists public.safety_trainings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  title text not null,
  session_date date not null,
  instructor text,
  notes text,
  status text not null default 'scheduled',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint safety_trainings_title_check check (char_length(trim(title)) between 3 and 200),
  constraint safety_trainings_status_check check (status in ('scheduled', 'completed', 'cancelled'))
);

create index if not exists safety_trainings_company_date_idx
  on public.safety_trainings (company_id, session_date desc, created_at desc);

create table if not exists public.safety_training_attendance (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  training_id uuid not null references public.safety_trainings(id) on delete cascade,
  employee_id uuid not null references public.safety_employees(id) on delete cascade,
  status text not null default 'present',
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_at timestamptz not null default now(),
  constraint safety_training_attendance_status_check check (status in ('present', 'absent', 'justified')),
  constraint safety_training_attendance_unique_key unique (company_id, training_id, employee_id)
);

create index if not exists safety_training_attendance_training_idx
  on public.safety_training_attendance (training_id, recorded_at desc);
create index if not exists safety_training_attendance_employee_idx
  on public.safety_training_attendance (employee_id, recorded_at desc);

alter table public.safety_checklists enable row level security;
alter table public.safety_checklist_items enable row level security;
alter table public.safety_points enable row level security;
alter table public.safety_inspections enable row level security;
alter table public.safety_inspection_answers enable row level security;
alter table public.safety_employees enable row level security;
alter table public.safety_trainings enable row level security;
alter table public.safety_training_attendance enable row level security;

grant select, insert, update, delete on public.safety_checklists to authenticated;
grant select, insert, update, delete on public.safety_checklist_items to authenticated;
grant select, insert, update, delete on public.safety_points to authenticated;
grant select, insert, update on public.safety_inspections to authenticated;
grant select, insert, update on public.safety_inspection_answers to authenticated;
grant select, insert, update on public.safety_employees to authenticated;
grant select, insert, update on public.safety_trainings to authenticated;
grant select, insert, update on public.safety_training_attendance to authenticated;

drop policy if exists "members read company safety checklists" on public.safety_checklists;
create policy "members read company safety checklists" on public.safety_checklists
for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());

drop policy if exists "safety managers create company checklists" on public.safety_checklists;
create policy "safety managers create company checklists" on public.safety_checklists
for insert to authenticated
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

drop policy if exists "safety managers update company checklists" on public.safety_checklists;
create policy "safety managers update company checklists" on public.safety_checklists
for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

drop policy if exists "safety managers delete company checklists" on public.safety_checklists;
create policy "safety managers delete company checklists" on public.safety_checklists
for delete to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

drop policy if exists "members read company safety checklist items" on public.safety_checklist_items;
create policy "members read company safety checklist items" on public.safety_checklist_items
for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());

drop policy if exists "safety managers create company checklist items" on public.safety_checklist_items;
create policy "safety managers create company checklist items" on public.safety_checklist_items
for insert to authenticated
with check (
  public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[])
  and exists (
    select 1
    from public.safety_checklists as checklist
    where checklist.id = checklist_id
      and checklist.company_id = company_id
  )
);

drop policy if exists "safety managers update company checklist items" on public.safety_checklist_items;
create policy "safety managers update company checklist items" on public.safety_checklist_items
for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (
  public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[])
  and exists (
    select 1
    from public.safety_checklists as checklist
    where checklist.id = checklist_id
      and checklist.company_id = company_id
  )
);

drop policy if exists "safety managers delete company checklist items" on public.safety_checklist_items;
create policy "safety managers delete company checklist items" on public.safety_checklist_items
for delete to authenticated
using (
  public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[])
  and exists (
    select 1
    from public.safety_checklists as checklist
    where checklist.id = checklist_id
      and checklist.company_id = company_id
  )
);

drop policy if exists "members read company safety points" on public.safety_points;
create policy "members read company safety points" on public.safety_points
for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());

drop policy if exists "safety managers create company points" on public.safety_points;
create policy "safety managers create company points" on public.safety_points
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
);

drop policy if exists "safety managers update company points" on public.safety_points;
create policy "safety managers update company points" on public.safety_points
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
);

drop policy if exists "safety managers delete company points" on public.safety_points;
create policy "safety managers delete company points" on public.safety_points
for delete to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

drop policy if exists "members read company safety inspections" on public.safety_inspections;
create policy "members read company safety inspections" on public.safety_inspections
for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());

drop policy if exists "safety operators create company inspections" on public.safety_inspections;
create policy "safety operators create company inspections" on public.safety_inspections
for insert to authenticated
with check (
  public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent']::text[])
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
using (public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent']::text[]))
with check (
  public.has_company_role(company_id, array['owner', 'admin', 'manager', 'agent']::text[])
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

drop policy if exists "members read company safety inspection answers" on public.safety_inspection_answers;
create policy "members read company safety inspection answers" on public.safety_inspection_answers
for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());

drop policy if exists "safety operators create company inspection answers" on public.safety_inspection_answers;
create policy "safety operators create company inspection answers" on public.safety_inspection_answers
for insert to authenticated
with check (
  public.has_company_role(public.safety_inspection_answers.company_id, array['owner', 'admin', 'manager', 'agent']::text[])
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
using (public.has_company_role(public.safety_inspection_answers.company_id, array['owner', 'admin', 'manager', 'agent']::text[]))
with check (
  public.has_company_role(public.safety_inspection_answers.company_id, array['owner', 'admin', 'manager', 'agent']::text[])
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

drop policy if exists "members read company safety employees" on public.safety_employees;
create policy "members read company safety employees" on public.safety_employees
for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());

drop policy if exists "safety managers create company employees" on public.safety_employees;
create policy "safety managers create company employees" on public.safety_employees
for insert to authenticated
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

drop policy if exists "safety managers update company employees" on public.safety_employees;
create policy "safety managers update company employees" on public.safety_employees
for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

drop policy if exists "members read company safety trainings" on public.safety_trainings;
create policy "members read company safety trainings" on public.safety_trainings
for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());

drop policy if exists "safety managers create company trainings" on public.safety_trainings;
create policy "safety managers create company trainings" on public.safety_trainings
for insert to authenticated
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

drop policy if exists "safety managers update company trainings" on public.safety_trainings;
create policy "safety managers update company trainings" on public.safety_trainings
for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

drop policy if exists "members read company safety training attendance" on public.safety_training_attendance;
create policy "members read company safety training attendance" on public.safety_training_attendance
for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());

drop policy if exists "safety managers create company training attendance" on public.safety_training_attendance;
create policy "safety managers create company training attendance" on public.safety_training_attendance
for insert to authenticated
with check (
  public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[])
  and exists (
    select 1
    from public.safety_trainings as training
    where training.id = training_id
      and training.company_id = company_id
  )
  and exists (
    select 1
    from public.safety_employees as employee
    where employee.id = employee_id
      and employee.company_id = company_id
  )
);

drop policy if exists "safety managers update company training attendance" on public.safety_training_attendance;
create policy "safety managers update company training attendance" on public.safety_training_attendance
for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (
  public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[])
  and exists (
    select 1
    from public.safety_trainings as training
    where training.id = training_id
      and training.company_id = company_id
  )
  and exists (
    select 1
    from public.safety_employees as employee
    where employee.id = employee_id
      and employee.company_id = company_id
  )
);
