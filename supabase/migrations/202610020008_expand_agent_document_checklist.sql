update public.case_requirements as requirement
set required = false,
    status = 'not_applicable',
    review_note = concat_ws(E'\n', nullif(requirement.review_note, ''), 'Requisito reemplazado por el checklist documental detallado.'),
    updated_at = now()
from public.case_files as case_file
where requirement.case_file_id = case_file.id
  and requirement.company_id = case_file.company_id
  and case_file.company_id = 'c4028a87-23ba-444e-8501-98e6d086bf65'::uuid
  and case_file.process_type in ('inscripcion_agente_seguridad', 'renovacion_agente_seguridad')
  and case_file.status not in ('completed', 'cancelled')
  and requirement.requirement_key in ('identificacion', 'curso_seguridad_privada');

insert into public.case_requirements (
  company_id,
  case_file_id,
  requirement_key,
  label,
  required,
  status,
  review_note,
  received_at,
  position
)
select
  case_file.company_id,
  case_file.id,
  template.requirement_key,
  template.label,
  true,
  case
    when template.requirement_key = 'cedula_frente' and exists (
      select 1 from public.case_requirements as legacy
      where legacy.case_file_id = case_file.id
        and legacy.requirement_key = 'identificacion'
        and legacy.received_at is not null
    ) then 'received'
    when template.requirement_key = 'cedula_reverso' and exists (
      select 1 from public.case_requirements as legacy
      where legacy.case_file_id = case_file.id
        and legacy.requirement_key = 'curso_seguridad_privada'
        and legacy.received_at is not null
    ) then 'received'
    else 'missing'
  end,
  case
    when template.requirement_key in ('cedula_frente', 'cedula_reverso')
      then 'Estado preservado de las dos imágenes de cédula recibidas antes de ampliar el checklist.'
    else null
  end,
  case
    when template.requirement_key = 'cedula_frente' and exists (
      select 1 from public.case_requirements as legacy
      where legacy.case_file_id = case_file.id
        and legacy.requirement_key = 'identificacion'
        and legacy.received_at is not null
    ) then now()
    when template.requirement_key = 'cedula_reverso' and exists (
      select 1 from public.case_requirements as legacy
      where legacy.case_file_id = case_file.id
        and legacy.requirement_key = 'curso_seguridad_privada'
        and legacy.received_at is not null
    ) then now()
    else null
  end,
  template.position
from public.case_files as case_file
cross join (
  values
    ('cedula_frente', 'Foto del frente de la cédula vigente', 0),
    ('cedula_reverso', 'Foto del reverso de la cédula vigente', 1),
    ('antecedentes_penales', 'Hoja de delincuencia vigente', 4),
    ('titulo_educacion', 'Título de escuela o colegio', 5)
) as template(requirement_key, label, position)
where case_file.company_id = 'c4028a87-23ba-444e-8501-98e6d086bf65'::uuid
  and case_file.process_type in ('inscripcion_agente_seguridad', 'renovacion_agente_seguridad')
  and case_file.status not in ('completed', 'cancelled')
on conflict (company_id, case_file_id, requirement_key) do update
set label = excluded.label,
    required = true,
    position = excluded.position,
    updated_at = now();

update public.case_requirements as requirement
set position = case requirement.requirement_key
      when 'examen_psicologico' then 2
      when 'huellas_dactilares' then 3
      when 'examen_armas' then 6
      when 'portacion_vigente' then 7
      else requirement.position
    end,
    label = case requirement.requirement_key
      when 'examen_psicologico' then 'Comprobante de evaluación psicológica vigente'
      when 'huellas_dactilares' then 'Comprobante de huellas dactilares vigentes'
      else requirement.label
    end,
    updated_at = now()
from public.case_files as case_file
where requirement.case_file_id = case_file.id
  and requirement.company_id = case_file.company_id
  and case_file.company_id = 'c4028a87-23ba-444e-8501-98e6d086bf65'::uuid
  and case_file.process_type in ('inscripcion_agente_seguridad', 'renovacion_agente_seguridad')
  and case_file.status not in ('completed', 'cancelled');

update public.assistants
set system_prompt = system_prompt || E'\n\nDocumentos obligatorios para la revisión previa: cédula por ambos lados, evaluación psicológica vigente, huellas dactilares vigentes, hoja de delincuencia vigente y título de escuela o colegio. Si trabaja con arma, también examen teórico-práctico y portación vigente.',
    updated_at = now()
where id = 'ad000000-0000-4000-8000-000000000001'::uuid
  and company_id = 'c4028a87-23ba-444e-8501-98e6d086bf65'::uuid;