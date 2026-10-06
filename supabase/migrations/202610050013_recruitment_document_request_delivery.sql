alter table public.recruitment_job_applications
add column if not exists document_request_sent_at timestamptz;

create index if not exists recruitment_application_document_request_idx
on public.recruitment_job_applications (company_id, stage_id, document_request_sent_at)
where document_request_sent_at is null;