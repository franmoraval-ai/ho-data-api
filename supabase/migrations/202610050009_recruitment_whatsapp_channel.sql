alter table public.whatsapp_numbers
add column if not exists recruitment_company_id uuid
  references public.companies(id) on delete set null;

create index if not exists whatsapp_numbers_recruitment_company_idx
on public.whatsapp_numbers (recruitment_company_id)
where recruitment_company_id is not null;

update public.whatsapp_numbers
set recruitment_company_id = '9f567fe9-4ab7-41de-826b-5ceb1c8cdc47'
where phone_number_id = '1277605688775376'
  and company_id = '6bd1aa1d-a6c7-4993-856f-355ff4042472'
  and mode = 'notifications';