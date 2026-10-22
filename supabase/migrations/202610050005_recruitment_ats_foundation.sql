insert into public.dashboard_modules (name, slug, description, icon, route, active)
values ('Reclutamiento', 'reclutamiento', 'Vacantes, expedientes de talento y seguimiento de postulaciones.', 'BriefcaseBusiness', '/modules/recruitment', true)
on conflict (slug) do update
set name = excluded.name, description = excluded.description, icon = excluded.icon,
    route = excluded.route, active = excluded.active;

create table public.recruitment_stage_definitions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  stage_key text not null,
  name text not null,
  category text not null,
  position integer not null default 0,
  color text not null default 'gray',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recruitment_stage_company_key unique (company_id, stage_key),
  constraint recruitment_stage_id_company_key unique (id, company_id),
  constraint recruitment_stage_key_check check (stage_key ~ '^[a-z0-9]+(?:_[a-z0-9]+)*$'),
  constraint recruitment_stage_category_check check (category in ('new', 'screening', 'interview', 'offer', 'hired', 'rejected', 'withdrawn')),
  constraint recruitment_stage_position_check check (position >= 0),
  constraint recruitment_stage_color_check check (color in ('gray', 'blue', 'cyan', 'green', 'amber', 'red', 'violet'))
);

create index recruitment_stage_company_position_idx
  on public.recruitment_stage_definitions (company_id, active, position);

create table public.recruitment_job_openings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  title text not null,
  department text,
  location text,
  employment_type text not null default 'full_time',
  description text,
  requirements text,
  status text not null default 'draft',
  openings_count integer not null default 1,
  published_at timestamptz,
  closes_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recruitment_job_id_company_key unique (id, company_id),
  constraint recruitment_job_employment_type_check check (employment_type in ('full_time', 'part_time', 'temporary', 'contract', 'internship')),
  constraint recruitment_job_status_check check (status in ('draft', 'published', 'paused', 'closed')),
  constraint recruitment_job_openings_check check (openings_count > 0),
  constraint recruitment_job_dates_check check (closes_at is null or published_at is null or closes_at >= published_at)
);

create index recruitment_job_company_status_idx
  on public.recruitment_job_openings (company_id, status, created_at desc);

create table public.recruitment_candidate_profiles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete set null,
  whatsapp_conversation_id uuid references public.conversations(id) on delete set null,
  first_name text not null,
  last_name text,
  identification text,
  phone text,
  email text,
  province text,
  canton text,
  district text,
  years_experience numeric(4,1),
  experience_summary text,
  education text,
  skills text[] not null default '{}',
  availability text,
  preferred_schedule text,
  transportation text,
  driver_license text,
  source text not null default 'manual',
  status text not null default 'active',
  profile_completion_percentage integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recruitment_candidate_id_company_key unique (id, company_id),
  constraint recruitment_candidate_source_check check (source in ('manual', 'whatsapp', 'form', 'referral', 'import')),
  constraint recruitment_candidate_status_check check (status in ('active', 'hired', 'inactive', 'archived')),
  constraint recruitment_candidate_completion_check check (profile_completion_percentage between 0 and 100),
  constraint recruitment_candidate_experience_check check (years_experience is null or years_experience >= 0)
);

create unique index recruitment_candidate_company_identification_key
  on public.recruitment_candidate_profiles (company_id, identification)
  where identification is not null;
create index recruitment_candidate_company_status_idx
  on public.recruitment_candidate_profiles (company_id, status, created_at desc);
create index recruitment_candidate_company_phone_idx
  on public.recruitment_candidate_profiles (company_id, phone)
  where phone is not null;

create table public.recruitment_job_applications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  candidate_id uuid not null,
  job_id uuid not null,
  stage_id uuid not null,
  assigned_recruiter_id uuid references auth.users(id) on delete set null,
  application_source text not null default 'manual',
  applied_at timestamptz not null default now(),
  last_contact_at timestamptz,
  next_followup_at timestamptz,
  interview_at timestamptz,
  score integer,
  priority text not null default 'normal',
  notes text,
  rejection_reason text,
  hired_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recruitment_application_id_company_key unique (id, company_id),
  constraint recruitment_application_candidate_fkey foreign key (candidate_id, company_id)
    references public.recruitment_candidate_profiles(id, company_id) on delete cascade,
  constraint recruitment_application_job_fkey foreign key (job_id, company_id)
    references public.recruitment_job_openings(id, company_id) on delete cascade,
  constraint recruitment_application_stage_fkey foreign key (stage_id, company_id)
    references public.recruitment_stage_definitions(id, company_id) on delete restrict,
  constraint recruitment_application_candidate_job_key unique (company_id, candidate_id, job_id),
  constraint recruitment_application_source_check check (application_source in ('manual', 'whatsapp', 'form', 'referral', 'import')),
  constraint recruitment_application_score_check check (score is null or score between 0 and 100),
  constraint recruitment_application_priority_check check (priority in ('low', 'normal', 'high', 'urgent'))
);

create index recruitment_application_pipeline_idx
  on public.recruitment_job_applications (company_id, job_id, stage_id, updated_at desc);
create index recruitment_application_followup_idx
  on public.recruitment_job_applications (company_id, next_followup_at)
  where next_followup_at is not null;

create table public.recruitment_application_stage_history (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  application_id uuid not null,
  from_stage_id uuid,
  to_stage_id uuid not null,
  note text,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint recruitment_stage_history_application_fkey foreign key (application_id, company_id)
    references public.recruitment_job_applications(id, company_id) on delete cascade,
  constraint recruitment_stage_history_from_fkey foreign key (from_stage_id, company_id)
    references public.recruitment_stage_definitions(id, company_id) on delete restrict,
  constraint recruitment_stage_history_to_fkey foreign key (to_stage_id, company_id)
    references public.recruitment_stage_definitions(id, company_id) on delete restrict
);

create index recruitment_stage_history_application_idx
  on public.recruitment_application_stage_history (application_id, created_at desc);

create table public.recruitment_interviews (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  application_id uuid not null,
  scheduled_at timestamptz not null,
  duration_minutes integer not null default 30,
  location text,
  interviewer_id uuid references auth.users(id) on delete set null,
  status text not null default 'scheduled',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recruitment_interview_application_fkey foreign key (application_id, company_id)
    references public.recruitment_job_applications(id, company_id) on delete cascade,
  constraint recruitment_interview_duration_check check (duration_minutes between 10 and 480),
  constraint recruitment_interview_status_check check (status in ('scheduled', 'completed', 'cancelled', 'no_show'))
);

create index recruitment_interview_company_schedule_idx
  on public.recruitment_interviews (company_id, scheduled_at, status);

create table public.recruitment_followups (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  application_id uuid not null,
  due_at timestamptz not null,
  assigned_to uuid references auth.users(id) on delete set null,
  status text not null default 'pending',
  note text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recruitment_followup_application_fkey foreign key (application_id, company_id)
    references public.recruitment_job_applications(id, company_id) on delete cascade,
  constraint recruitment_followup_status_check check (status in ('pending', 'completed', 'cancelled'))
);

create index recruitment_followup_company_due_idx
  on public.recruitment_followups (company_id, status, due_at);

create table public.employee_profiles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  hr_person_id uuid not null references public.hr_people(id) on delete cascade,
  candidate_id uuid not null,
  application_id uuid not null,
  employee_number text,
  hire_date date not null,
  position text not null,
  work_site text,
  supervisor_id uuid references auth.users(id) on delete set null,
  employment_status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint employee_profile_candidate_fkey foreign key (candidate_id, company_id)
    references public.recruitment_candidate_profiles(id, company_id) on delete restrict,
  constraint employee_profile_application_fkey foreign key (application_id, company_id)
    references public.recruitment_job_applications(id, company_id) on delete restrict,
  constraint employee_profile_application_key unique (company_id, application_id),
  constraint employee_profile_hr_person_key unique (company_id, hr_person_id),
  constraint employee_profile_number_key unique (company_id, employee_number),
  constraint employee_profile_status_check check (employment_status in ('active', 'inactive', 'terminated'))
);

create or replace function public.seed_recruitment_stages(target_company_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_company_role(target_company_id, array['owner', 'admin', 'manager']::text[])
    and not public.is_internal_operator() then
    raise exception 'not_authorized';
  end if;

  insert into public.recruitment_stage_definitions (company_id, stage_key, name, category, position, color)
  values
    (target_company_id, 'new', 'Nuevo', 'new', 10, 'blue'),
    (target_company_id, 'profile_incomplete', 'Expediente incompleto', 'screening', 20, 'amber'),
    (target_company_id, 'screening', 'Preselección', 'screening', 30, 'cyan'),
    (target_company_id, 'qualified', 'Calificado', 'screening', 40, 'green'),
    (target_company_id, 'interview_pending', 'Entrevista pendiente', 'interview', 50, 'amber'),
    (target_company_id, 'interview_scheduled', 'Entrevista programada', 'interview', 60, 'violet'),
    (target_company_id, 'interviewed', 'Entrevistado', 'interview', 70, 'blue'),
    (target_company_id, 'offer', 'Oferta', 'offer', 80, 'green'),
    (target_company_id, 'hired', 'Contratado', 'hired', 90, 'green'),
    (target_company_id, 'rejected', 'Descartado', 'rejected', 100, 'red'),
    (target_company_id, 'withdrawn', 'Retiró postulación', 'withdrawn', 110, 'gray')
  on conflict (company_id, stage_key) do nothing;
end;
$$;

create or replace function public.change_recruitment_application_stage(
  target_company_id uuid,
  target_application_id uuid,
  target_stage_id uuid,
  target_note text default null,
  target_hire_date date default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  application_record public.recruitment_job_applications;
  candidate_record public.recruitment_candidate_profiles;
  job_record public.recruitment_job_openings;
  stage_record public.recruitment_stage_definitions;
  created_hr_person_id uuid;
begin
  if not public.has_company_role(target_company_id, array['owner', 'admin', 'manager']::text[]) then
    raise exception 'not_authorized';
  end if;

  select * into application_record
  from public.recruitment_job_applications
  where id = target_application_id and company_id = target_company_id
  for update;
  if application_record.id is null then raise exception 'application_not_found'; end if;

  select * into stage_record
  from public.recruitment_stage_definitions
  where id = target_stage_id and company_id = target_company_id and active = true;
  if stage_record.id is null then raise exception 'stage_not_found'; end if;

  update public.recruitment_job_applications
  set stage_id = target_stage_id,
      rejection_reason = case when stage_record.category = 'rejected' then nullif(left(target_note, 1000), '') else rejection_reason end,
      hired_at = case when stage_record.category = 'hired' then coalesce(target_hire_date, current_date) else hired_at end,
      updated_at = now()
  where id = application_record.id and company_id = target_company_id;

  insert into public.recruitment_application_stage_history (
    company_id, application_id, from_stage_id, to_stage_id, note, actor_id
  ) values (
    target_company_id, application_record.id, application_record.stage_id,
    target_stage_id, nullif(left(target_note, 2000), ''), (select auth.uid())
  );

  if stage_record.category = 'hired' then
    select * into candidate_record
    from public.recruitment_candidate_profiles
    where id = application_record.candidate_id and company_id = target_company_id
    for update;

    select * into job_record
    from public.recruitment_job_openings
    where id = application_record.job_id and company_id = target_company_id;

    select profile.hr_person_id into created_hr_person_id
    from public.employee_profiles as profile
    where profile.company_id = target_company_id
      and profile.application_id = application_record.id;

    if created_hr_person_id is null then
      insert into public.hr_people (
        company_id, contact_id, person_type, full_name, email, phone,
        position, department, status, hired_at
      ) values (
        target_company_id, candidate_record.contact_id, 'employee',
        trim(candidate_record.first_name || ' ' || coalesce(candidate_record.last_name, '')),
        candidate_record.email, candidate_record.phone, job_record.title,
        job_record.department, 'active', coalesce(target_hire_date, current_date)
      ) returning id into created_hr_person_id;

      insert into public.employee_profiles (
        company_id, hr_person_id, candidate_id, application_id, hire_date,
        position, work_site
      ) values (
        target_company_id, created_hr_person_id, candidate_record.id,
        application_record.id, coalesce(target_hire_date, current_date),
        job_record.title, job_record.location
      );
    end if;

    update public.recruitment_candidate_profiles
    set status = 'hired', updated_at = now()
    where id = candidate_record.id and company_id = target_company_id;
  end if;

  return created_hr_person_id;
end;
$$;

create or replace function public.create_recruitment_candidate_application(
  target_company_id uuid,
  target_job_id uuid,
  target_first_name text,
  target_last_name text default null,
  target_identification text default null,
  target_phone text default null,
  target_email text default null,
  target_province text default null,
  target_experience_summary text default null,
  target_availability text default null,
  target_source text default 'manual'
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  created_candidate_id uuid;
  created_application_id uuid;
  initial_stage_id uuid;
  completion integer := 20;
begin
  if not public.has_company_role(target_company_id, array['owner', 'admin', 'manager']::text[]) then
    raise exception 'not_authorized';
  end if;
  if nullif(trim(target_first_name), '') is null then raise exception 'first_name_required'; end if;
  if target_source not in ('manual', 'whatsapp', 'form', 'referral', 'import') then raise exception 'invalid_source'; end if;
  if not exists (
    select 1 from public.recruitment_job_openings as job
    where job.id = target_job_id and job.company_id = target_company_id
      and job.status in ('draft', 'published', 'paused')
  ) then raise exception 'job_not_found'; end if;

  select stage.id into initial_stage_id
  from public.recruitment_stage_definitions as stage
  where stage.company_id = target_company_id and stage.stage_key = 'new' and stage.active = true;
  if initial_stage_id is null then raise exception 'initial_stage_not_found'; end if;

  completion := least(100, completion
    + case when nullif(trim(target_last_name), '') is not null then 10 else 0 end
    + case when nullif(trim(target_identification), '') is not null then 15 else 0 end
    + case when nullif(trim(target_phone), '') is not null then 15 else 0 end
    + case when nullif(trim(target_email), '') is not null then 10 else 0 end
    + case when nullif(trim(target_province), '') is not null then 10 else 0 end
    + case when nullif(trim(target_experience_summary), '') is not null then 10 else 0 end
    + case when nullif(trim(target_availability), '') is not null then 10 else 0 end);

  insert into public.recruitment_candidate_profiles (
    company_id, first_name, last_name, identification, phone, email, province,
    experience_summary, availability, source, profile_completion_percentage
  ) values (
    target_company_id, trim(target_first_name), nullif(trim(target_last_name), ''),
    nullif(trim(target_identification), ''), nullif(trim(target_phone), ''),
    nullif(trim(target_email), ''), nullif(trim(target_province), ''),
    nullif(trim(target_experience_summary), ''), nullif(trim(target_availability), ''),
    target_source, completion
  ) returning id into created_candidate_id;

  insert into public.recruitment_job_applications (
    company_id, candidate_id, job_id, stage_id, application_source
  ) values (
    target_company_id, created_candidate_id, target_job_id, initial_stage_id, target_source
  ) returning id into created_application_id;

  insert into public.recruitment_application_stage_history (
    company_id, application_id, from_stage_id, to_stage_id, note, actor_id
  ) values (
    target_company_id, created_application_id, null, initial_stage_id,
    'Postulación creada', (select auth.uid())
  );

  return created_application_id;
end;
$$;

revoke all on function public.seed_recruitment_stages(uuid) from public;
grant execute on function public.seed_recruitment_stages(uuid) to authenticated;
revoke all on function public.change_recruitment_application_stage(uuid, uuid, uuid, text, date) from public;
grant execute on function public.change_recruitment_application_stage(uuid, uuid, uuid, text, date) to authenticated;
revoke all on function public.create_recruitment_candidate_application(uuid, uuid, text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.create_recruitment_candidate_application(uuid, uuid, text, text, text, text, text, text, text, text, text) to authenticated;

alter table public.recruitment_stage_definitions enable row level security;
alter table public.recruitment_job_openings enable row level security;
alter table public.recruitment_candidate_profiles enable row level security;
alter table public.recruitment_job_applications enable row level security;
alter table public.recruitment_application_stage_history enable row level security;
alter table public.recruitment_interviews enable row level security;
alter table public.recruitment_followups enable row level security;
alter table public.employee_profiles enable row level security;

grant select, insert, update on public.recruitment_stage_definitions to authenticated;
grant select, insert, update on public.recruitment_job_openings to authenticated;
grant select, insert, update on public.recruitment_candidate_profiles to authenticated;
grant select, insert, update on public.recruitment_job_applications to authenticated;
grant select on public.recruitment_application_stage_history to authenticated;
grant select, insert, update on public.recruitment_interviews to authenticated;
grant select, insert, update on public.recruitment_followups to authenticated;
grant select on public.employee_profiles to authenticated;

create policy "members read recruitment stages" on public.recruitment_stage_definitions for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());
create policy "recruiters create recruitment stages" on public.recruitment_stage_definitions for insert to authenticated
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));
create policy "recruiters update recruitment stages" on public.recruitment_stage_definitions for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

create policy "members read recruitment jobs" on public.recruitment_job_openings for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());
create policy "recruiters create recruitment jobs" on public.recruitment_job_openings for insert to authenticated
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));
create policy "recruiters update recruitment jobs" on public.recruitment_job_openings for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

create policy "members read recruitment candidates" on public.recruitment_candidate_profiles for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());
create policy "recruiters create recruitment candidates" on public.recruitment_candidate_profiles for insert to authenticated
with check (
  public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[])
  and (contact_id is null or exists (select 1 from public.contacts as contact where contact.id = contact_id and contact.company_id = company_id))
  and (whatsapp_conversation_id is null or exists (select 1 from public.conversations as conversation where conversation.id = whatsapp_conversation_id and conversation.company_id = company_id))
);
create policy "recruiters update recruitment candidates" on public.recruitment_candidate_profiles for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

create policy "members read recruitment applications" on public.recruitment_job_applications for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());
create policy "recruiters create recruitment applications" on public.recruitment_job_applications for insert to authenticated
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

create policy "members read recruitment history" on public.recruitment_application_stage_history for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());

create policy "members read recruitment interviews" on public.recruitment_interviews for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());
create policy "recruiters create recruitment interviews" on public.recruitment_interviews for insert to authenticated
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));
create policy "recruiters update recruitment interviews" on public.recruitment_interviews for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

create policy "members read recruitment followups" on public.recruitment_followups for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());
create policy "recruiters create recruitment followups" on public.recruitment_followups for insert to authenticated
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));
create policy "recruiters update recruitment followups" on public.recruitment_followups for update to authenticated
using (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]))
with check (public.has_company_role(company_id, array['owner', 'admin', 'manager']::text[]));

create policy "members read employee profiles" on public.employee_profiles for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());

insert into public.recruitment_stage_definitions (company_id, stage_key, name, category, position, color)
select company.id, stage.stage_key, stage.name, stage.category, stage.position, stage.color
from public.companies as company
cross join (values
  ('new', 'Nuevo', 'new', 10, 'blue'),
  ('profile_incomplete', 'Expediente incompleto', 'screening', 20, 'amber'),
  ('screening', 'Preselección', 'screening', 30, 'cyan'),
  ('qualified', 'Calificado', 'screening', 40, 'green'),
  ('interview_pending', 'Entrevista pendiente', 'interview', 50, 'amber'),
  ('interview_scheduled', 'Entrevista programada', 'interview', 60, 'violet'),
  ('interviewed', 'Entrevistado', 'interview', 70, 'blue'),
  ('offer', 'Oferta', 'offer', 80, 'green'),
  ('hired', 'Contratado', 'hired', 90, 'green'),
  ('rejected', 'Descartado', 'rejected', 100, 'red'),
  ('withdrawn', 'Retiró postulación', 'withdrawn', 110, 'gray')
) as stage(stage_key, name, category, position, color)
on conflict (company_id, stage_key) do nothing;
