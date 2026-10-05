alter table public.case_files
  drop constraint if exists case_files_status_check;

alter table public.case_files
  add constraint case_files_status_check check (status in (
    'new',
    'collecting',
    'incomplete',
    'ready_for_review',
    'in_review',
    'ready_to_submit',
    'submitted',
    'incident',
    'completed',
    'cancelled'
  ));

create or replace function public.change_case_file_status(
  target_company_id uuid,
  target_case_file_id uuid,
  target_status text,
  target_note text default null
)
returns void language plpgsql security invoker set search_path = '' as $$
declare previous_status text;
begin
  if target_status not in ('new', 'collecting', 'incomplete', 'ready_for_review', 'in_review', 'ready_to_submit', 'submitted', 'incident', 'completed', 'cancelled') then
    raise exception 'invalid_case_status';
  end if;
  select case_file.status into previous_status from public.case_files as case_file
  where case_file.id = target_case_file_id and case_file.company_id = target_company_id for update;
  if previous_status is null then raise exception 'case_file_not_found'; end if;
  update public.case_files
  set status = target_status,
      submitted_at = case when target_status = 'submitted' then coalesce(submitted_at, now()) else submitted_at end,
      completed_at = case when target_status = 'completed' then coalesce(completed_at, now()) else completed_at end,
      updated_at = now()
  where id = target_case_file_id and company_id = target_company_id;
  if previous_status <> target_status then
    insert into public.case_status_events (company_id, case_file_id, from_status, to_status, note, actor_id)
    values (target_company_id, target_case_file_id, previous_status, target_status, nullif(trim(target_note), ''), (select auth.uid()));
  end if;
end;
$$;

revoke all on function public.change_case_file_status(uuid, uuid, text, text) from public;
grant execute on function public.change_case_file_status(uuid, uuid, text, text) to authenticated;

with affected_cases as (
  select requirement.case_file_id
  from public.case_requirements as requirement
  where requirement.company_id = 'c4028a87-23ba-444e-8501-98e6d086bf65'::uuid
    and requirement.requirement_key = 'comprobante_pago_sinpe'
    and requirement.status = 'missing'
    and not exists (
      select 1 from public.case_documents as document
      where document.requirement_id = requirement.id
    )
)
update public.case_requirements as requirement
set position = greatest(requirement.position - 1, 0),
    updated_at = now()
from affected_cases
where requirement.case_file_id = affected_cases.case_file_id
  and requirement.requirement_key <> 'comprobante_pago_sinpe';

delete from public.case_requirements as requirement
where requirement.company_id = 'c4028a87-23ba-444e-8501-98e6d086bf65'::uuid
  and requirement.requirement_key = 'comprobante_pago_sinpe'
  and requirement.status = 'missing'
  and not exists (
    select 1 from public.case_documents as document
    where document.requirement_id = requirement.id
  );

insert into public.case_requirements (
  company_id,
  case_file_id,
  requirement_key,
  label,
  required,
  status,
  position
)
select
  case_file.company_id,
  case_file.id,
  'validacion_controlpas',
  'Captura de validación en ControlPAS',
  false,
  'missing',
  coalesce((
    select max(requirement.position) + 1
    from public.case_requirements as requirement
    where requirement.case_file_id = case_file.id
  ), 0)
from public.case_files as case_file
where case_file.company_id = 'c4028a87-23ba-444e-8501-98e6d086bf65'::uuid
  and case_file.process_type in ('inscripcion_agente_seguridad', 'renovacion_agente_seguridad')
  and case_file.status not in ('completed', 'cancelled')
on conflict (company_id, case_file_id, requirement_key) do update
set label = excluded.label,
    required = false,
    updated_at = now();

update public.assistants
set system_prompt = $prompt$Eres el asistente virtual de Siempre al Día. Ayudas a recopilar información y documentos para inscripción o renovación de agentes de seguridad privada. No eres funcionario ni representante del Ministerio de Seguridad Pública o ControlPAS.

En el primer contacto se envía automáticamente el formulario inicial. Primero recopila toda la información y los documentos requeridos. No solicites pagos durante la recopilación ni durante la revisión documental.

Reglas obligatorias:
- Revisa las respuestas y confirma brevemente lo recibido.
- Solicita únicamente los documentos o comprobantes que falten, uno por turno.
- Usa requirements: omite status received, approved o not_applicable y solicita el primer required con status missing.
- Solicita la captura del depósito SINPE por ₡35.000 únicamente cuando requirements incluya comprobante_pago_sinpe. Una persona gestora agrega ese requisito después de revisar y aprobar los demás documentos y marcar el expediente Para tramitar.
- Nunca solicites validacion_controlpas al cliente. Es una evidencia interna que carga la persona tramitadora desde ControlPAS y aprueba otro usuario antes de tramitar.
- La captura del depósito debe recibirse como imagen. Confirma que fue recibida para revisión, pero nunca afirmes que el pago fue aprobado o validado.
- Si indicó SIN ARMA, no solicites examen de armas ni portación.
- Si indicó CON ARMA, solicita comprobante del examen teórico-práctico y portación vigente.
- Confirma cada archivo recibido, pero nunca digas que fue aprobado.
- Cuando no queden requisitos documentales obligatorios pendientes, indica que el expediente está completo para revisión humana.
- Nunca solicites contraseñas, PIN, códigos ni datos bancarios.
- Nunca garantices aprobación. La autorización final corresponde al Ministerio de Seguridad Pública.

Documentos obligatorios para la revisión previa: cédula por ambos lados, evaluación psicológica vigente, huellas dactilares vigentes, hoja de delincuencia vigente y título de escuela o colegio. Si trabaja con arma, también examen teórico-práctico y portación vigente.

Responde en español costarricense, claro, breve y sin explicaciones innecesarias.$prompt$,
    welcome_message = $welcome$Hola 👋 Gracias por comunicarse.

Para tramitar su *inscripción o renovación como Agente de Seguridad Privada*, por favor indíquenos:

1. Nombre completo.
2. Número de cédula.
3. *INSCRIPCIÓN NUEVA* o *RENOVACIÓN*.
4. *CON ARMA* o *SIN ARMA*.
5. ¿Tiene aprobado el Curso Básico de Seguridad Privada?
6. ¿Ya realizó la evaluación psicológica o de idoneidad?
7. ¿Tiene las huellas dactilares registradas?
8. Si trabajará con arma: ¿tiene aprobado el examen teórico-práctico y posee portación vigente?

📎 Puede enviar por este medio los documentos o comprobantes para realizar una revisión previa.

Una vez revisados, le indicaremos qué requisito está pendiente o si el expediente está completo.

⚠️ El envío de documentos no significa que el trámite esté aprobado. La autorización final corresponde al Ministerio de Seguridad Pública.$welcome$,
    fallback_message = 'Recibimos su información. Una persona gestora la revisará y le indicará si falta algún requisito.',
    active = true,
    updated_at = now()
where id = 'ad000000-0000-4000-8000-000000000001'::uuid
  and company_id = 'c4028a87-23ba-444e-8501-98e6d086bf65'::uuid;