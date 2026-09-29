create table if not exists public.hr_people (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete set null,
  person_type text not null,
  employee_code text,
  full_name text not null,
  email text,
  phone text,
  position text,
  department text,
  status text not null default 'active',
  hired_at date,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hr_people_type_check check (person_type in ('employee', 'candidate')),
  constraint hr_people_status_check
    check (status in ('active', 'inactive', 'on_leave', 'hired', 'rejected', 'archived')),
  constraint hr_people_metadata_check check (jsonb_typeof(metadata) = 'object')
);

create unique index if not exists hr_people_company_employee_code_key
  on public.hr_people (company_id, employee_code)
  where employee_code is not null;
create index if not exists hr_people_company_type_status_idx
  on public.hr_people (company_id, person_type, status);

create table if not exists public.hr_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  person_id uuid references public.hr_people(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  request_type text not null,
  status text not null default 'pending',
  title text not null,
  description text,
  starts_on date,
  ends_on date,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hr_requests_type_check
    check (request_type in ('vacation', 'permission', 'sick_leave', 'certificate', 'inquiry', 'document', 'other')),
  constraint hr_requests_status_check
    check (status in ('pending', 'in_review', 'approved', 'rejected', 'resolved', 'cancelled')),
  constraint hr_requests_dates_check
    check (ends_on is null or starts_on is null or ends_on >= starts_on),
  constraint hr_requests_config_check check (jsonb_typeof(config) = 'object')
);

create index if not exists hr_requests_company_status_idx
  on public.hr_requests (company_id, status, created_at desc);
create index if not exists hr_requests_person_idx
  on public.hr_requests (person_id);

create table if not exists public.hr_evaluations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  person_id uuid not null references public.hr_people(id) on delete cascade,
  name text not null,
  status text not null default 'draft',
  competencies jsonb not null default '[]'::jsonb,
  answers jsonb not null default '[]'::jsonb,
  result jsonb not null default '{}'::jsonb,
  ai_summary text,
  human_review_status text not null default 'pending',
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hr_evaluations_status_check
    check (status in ('draft', 'in_progress', 'completed', 'reviewed', 'cancelled')),
  constraint hr_evaluations_review_check
    check (human_review_status in ('pending', 'reviewed', 'requires_follow_up')),
  constraint hr_evaluations_competencies_check check (jsonb_typeof(competencies) = 'array'),
  constraint hr_evaluations_answers_check check (jsonb_typeof(answers) = 'array'),
  constraint hr_evaluations_result_check check (jsonb_typeof(result) = 'object')
);

comment on column public.hr_evaluations.ai_summary is
  'Support material for human review. It must not make hiring decisions or infer sensitive traits.';

create index if not exists hr_evaluations_company_status_idx
  on public.hr_evaluations (company_id, status, created_at desc);
create index if not exists hr_evaluations_person_idx
  on public.hr_evaluations (person_id);

alter table public.hr_people enable row level security;
alter table public.hr_requests enable row level security;
alter table public.hr_evaluations enable row level security;

grant select, insert, update on public.hr_people to authenticated;
grant select, insert, update on public.hr_requests to authenticated;
grant select, insert, update on public.hr_evaluations to authenticated;

create policy "members read company hr people" on public.hr_people
for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());
create policy "hr managers create company people" on public.hr_people
for insert to authenticated
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));
create policy "hr managers update company people" on public.hr_people
for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

create policy "members read company hr requests" on public.hr_requests
for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());
create policy "hr managers create company requests" on public.hr_requests
for insert to authenticated
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));
create policy "hr managers update company requests" on public.hr_requests
for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

create policy "members read company hr evaluations" on public.hr_evaluations
for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());
create policy "hr managers create company evaluations" on public.hr_evaluations
for insert to authenticated
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));
create policy "hr managers update company evaluations" on public.hr_evaluations
for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));