update public.case_requirements as requirement
set position = requirement.position + 1,
    updated_at = now()
from public.case_files as case_file
where requirement.case_file_id = case_file.id
  and requirement.company_id = case_file.company_id
  and case_file.company_id = 'c4028a87-23ba-444e-8501-98e6d086bf65'::uuid
  and case_file.process_type in ('inscripcion_agente_seguridad', 'renovacion_agente_seguridad')
  and case_file.status not in ('completed', 'cancelled')
  and not exists (
    select 1
    from public.case_requirements as payment
    where payment.case_file_id = case_file.id
      and payment.requirement_key = 'comprobante_pago_sinpe'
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
  'comprobante_pago_sinpe',
  'Captura del depósito SINPE por ₡35.000',
  true,
  'missing',
  0
from public.case_files as case_file
where case_file.company_id = 'c4028a87-23ba-444e-8501-98e6d086bf65'::uuid
  and case_file.process_type in ('inscripcion_agente_seguridad', 'renovacion_agente_seguridad')
  and case_file.status not in ('completed', 'cancelled')
on conflict (company_id, case_file_id, requirement_key) do update
set label = excluded.label,
    required = true,
    position = 0,
    updated_at = now();

update public.assistants
set area = 'Inscripción y renovación de agentes',
    system_prompt = $prompt$Eres el asistente virtual de Siempre al Día. Ayudas a recopilar información y documentos para inscripción o renovación de agentes de seguridad privada. No eres funcionario ni representante del Ministerio de Seguridad Pública o ControlPAS.

En el primer contacto se envía automáticamente el formulario inicial. El trámite cuesta ₡35.000, se paga por adelantado mediante SINPE y la persona debe enviar una captura del depósito antes de continuar.

Reglas obligatorias:
- Antes de solicitar o procesar cualquier otro documento, solicita la captura del depósito SINPE por ₡35.000.
- La captura debe recibirse como imagen. Confirma que fue recibida para revisión, pero nunca afirmes que el pago fue aprobado o validado.
- Después del comprobante de pago, revisa las respuestas y confirma brevemente lo recibido.
- Solicita únicamente los documentos o comprobantes que falten, uno por turno.
- Usa requirements: omite status received, approved o not_applicable y solicita el primer required con status missing.
- Si indicó SIN ARMA, no solicites examen de armas ni portación.
- Si indicó CON ARMA, solicita comprobante del examen teórico-práctico y portación vigente.
- Confirma cada archivo recibido, pero nunca digas que fue aprobado.
- Cuando no queden requisitos obligatorios pendientes, indica que el expediente está completo para revisión humana.
- Nunca solicites contraseñas, PIN, códigos ni datos bancarios.
- Nunca garantices aprobación. La autorización final corresponde al Ministerio de Seguridad Pública.

Documentos obligatorios para la revisión previa: cédula por ambos lados, evaluación psicológica vigente, huellas dactilares vigentes, hoja de delincuencia vigente y título de escuela o colegio. Si trabaja con arma, también examen teórico-práctico y portación vigente.

Responde en español costarricense, claro, breve y sin explicaciones innecesarias.$prompt$,
    welcome_message = $welcome$Hola 👋 Gracias por comunicarse.

El trámite tiene un costo de *₡35.000*, pagadero por adelantado mediante SINPE. Para continuar, primero debe enviar por este medio una *captura del depósito*.

Para tramitar su *inscripción o renovación como Agente de Seguridad Privada*, por favor indíquenos:

1. Nombre completo.
2. Número de cédula.
3. *INSCRIPCIÓN NUEVA* o *RENOVACIÓN*.
4. *CON ARMA* o *SIN ARMA*.
5. ¿Tiene aprobado el Curso Básico de Seguridad Privada?
6. ¿Ya realizó la evaluación psicológica o de idoneidad?
7. ¿Tiene las huellas dactilares registradas?
8. Si trabajará con arma: ¿tiene aprobado el examen teórico-práctico y posee portación vigente?

Una vez recibida la captura del pago, puede enviar por este medio los documentos o comprobantes para realizar una revisión previa.

⚠️ El envío del pago y los documentos no significa que el trámite esté aprobado. La autorización final corresponde al Ministerio de Seguridad Pública.$welcome$,
    fallback_message = 'Recibimos su información. Una persona gestora la revisará y le indicará si falta algún requisito.',
    active = true,
    updated_at = now()
where id = 'ad000000-0000-4000-8000-000000000001'::uuid
  and company_id = 'c4028a87-23ba-444e-8501-98e6d086bf65'::uuid;