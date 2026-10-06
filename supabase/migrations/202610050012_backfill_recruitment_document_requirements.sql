insert into public.recruitment_document_requirements (
  company_id,
  application_id,
  document_kind,
  label,
  position
)
select
  application.company_id,
  application.id,
  requirement.document_kind,
  requirement.label,
  requirement.position
from public.recruitment_job_applications as application
join public.recruitment_stage_definitions as stage
  on stage.id = application.stage_id
 and stage.company_id = application.company_id
cross join (values
  ('identity_front', 'Cédula por delante', 10),
  ('identity_back', 'Cédula por detrás', 20),
  ('criminal_record', 'Hoja de delincuencia vigente', 30),
  ('resume', 'Currículum', 40)
) as requirement(document_kind, label, position)
where stage.stage_key in ('profile_incomplete', 'screening', 'qualified')
on conflict (company_id, application_id, document_kind) do nothing;
