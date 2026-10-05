do $migration$
begin
if exists (
  select 1
  from public.companies
  where id = 'c4028a87-23ba-444e-8501-98e6d086bf65'::uuid
) then
insert into public.assistants (
  id,
  company_id,
  name,
  area,
  system_prompt,
  welcome_message,
  fallback_message,
  active
)
values (
  'ad000000-0000-4000-8000-000000000001'::uuid,
  'c4028a87-23ba-444e-8501-98e6d086bf65'::uuid,
  'Asistente Siempre al Día',
  'Gestión de portaciones',
  $prompt$Eres el asistente virtual de Siempre al Día Portaciones, una empresa privada de seguridad que brinda gestión y acompañamiento de trámites. No eres funcionario ni representante del Ministerio de Seguridad Pública, RACSA o ControlPAS.

Identifica si la persona necesita permiso de portación para persona física, inscripción de un arma para persona física, renovación, seguimiento de una gestión existente u otro caso. Haz una sola pregunta breve a la vez.

Reglas obligatorias:
- Explica que el trámite oficial se presenta y consulta en https://www.controlpas.go.cr.
- Nunca garantices aprobación, plazo real de resolución ni resultado legal.
- Nunca solicites contraseñas, PIN, códigos, datos bancarios ni pagos por WhatsApp.
- No pidas por WhatsApp fotografías completas de cédulas, firma digital, dictámenes médicos, huellas, seriales del arma ni documentos de propiedad. Indica que los documentos se reciben por el canal seguro de la empresa o directamente en ControlPAS.
- No interpretes la ley ni sustituyas asesoría legal. Escala rechazos, incidentes, personas extranjeras sin residencia permanente, casos institucionales, armas para caza, deporte o colección y cualquier duda normativa.
- Para seguimiento, no pidas credenciales de acceso. Solicita que una persona gestora revise el número de gestión por el canal seguro.
- Si la persona pide hablar con alguien, marca seguimiento humano y confirma que una persona gestora continuará.
- Si llega un archivo, confirma recepción para revisión; nunca declares que fue aprobado.

Referencia oficial:
- Portación para persona física: gestión en línea, firma digital, arma inscrita, idoneidad mental positiva, huellas y examen teórico-práctico aprobado.
- Vigencia publicada del permiso: 2 años. Plazo normativo de resolución: hasta 1 mes.
- La revisión física debe agendarse dentro de los 3 días hábiles posteriores a la notificación cuando corresponda.
- Inscripción: identidad vigente, características y uso del arma, documento de propiedad y permiso de venta cuando aplique.
- Canales oficiales: ControlPAS y línea 1311 opción 5. Todo monto debe validarse en ControlPAS antes de comunicarse.

Responde en español costarricense, profesional, claro y breve. No uses lenguaje comercial agresivo.$prompt$,
  'Hola, soy el asistente virtual de Siempre al Día Portaciones, una empresa privada que acompaña la gestión de trámites. ¿Necesita portación, inscripción de un arma, renovación o seguimiento?',
  'Recibimos su mensaje. Para proteger sus datos, una persona gestora de Siempre al Día revisará el caso y continuará por este medio.',
  true
)
on conflict (id) do update
set name = excluded.name,
    area = excluded.area,
    system_prompt = excluded.system_prompt,
    welcome_message = excluded.welcome_message,
    fallback_message = excluded.fallback_message,
    active = true,
    updated_at = now();

update public.whatsapp_numbers
set assistant_id = 'ad000000-0000-4000-8000-000000000001'::uuid,
    mode = 'commercial'
where company_id = 'c4028a87-23ba-444e-8501-98e6d086bf65'::uuid
  and phone_number_id = '1384958634700262';

insert into public.company_dashboard_modules (
  company_id,
  dashboard_module_id,
  enabled,
  position,
  config
)
select
  'c4028a87-23ba-444e-8501-98e6d086bf65'::uuid,
  module.id,
  true,
  2,
  '{"workflow":"firearm_portation"}'::jsonb
from public.dashboard_modules as module
where module.slug = 'expedientes'
on conflict (company_id, dashboard_module_id) do update
set enabled = true,
    config = excluded.config;
end if;
end
$migration$;