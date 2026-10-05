alter table public.hr_people
  add constraint hr_people_id_company_key unique (id, company_id);

alter table public.employee_profiles
  drop constraint employee_profiles_hr_person_id_fkey;

alter table public.employee_profiles
  add constraint employee_profile_hr_person_fkey
  foreign key (hr_person_id, company_id)
  references public.hr_people(id, company_id)
  on delete cascade;