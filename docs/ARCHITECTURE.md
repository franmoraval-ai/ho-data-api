# Arquitectura de HO Data

## Multiempresa

`companies` es la raiz del tenant. Los datos operativos incluyen `company_id` y las consultas del panel lo filtran explicitamente. RLS usa membresias activas de `company_members` como ultima barrera. Una empresa interna marcada con `is_internal` habilita las funciones administrativas de HO Data.

Roles disponibles: `owner`, `admin`, `manager`, `agent`, `viewer`.

## Autenticacion y autorizacion

Supabase Auth mantiene sesiones mediante cookies SSR. `proxy.ts` actualiza la sesion, mientras `getCurrentMembership` obtiene usuario, empresa y rol en servidor. Las rutas privadas redirigen a `/login` cuando falta una membresia activa.

Las operaciones sensibles validan nuevamente rol, empresa y modulo en Server Actions o funciones SQL. La visibilidad del frontend nunca es el unico control.

## Productos y modulos

- `products`: catalogo comercial global.
- `company_products`: productos contratados por empresa.
- `dashboard_modules`: catalogo de capacidades navegables.
- `company_dashboard_modules`: activacion, orden y configuracion JSON por empresa.

El panel interno configura estas asignaciones desde la ficha 360. El layout del cliente consulta solo modulos globalmente activos y habilitados para su empresa.

## Dashboards

El dashboard interno muestra CRM, clientes y analitica de HO Data. El dashboard cliente no depende de una industria hardcodeada: renderiza accesos a partir de `company_dashboard_modules`. Las rutas genericas `/modules/[slug]` comprueban la asignacion en servidor.

## WhatsApp e IA

```mermaid
flowchart LR
  Meta[Meta Cloud API] --> Webhook[/api/webhook]
  Webhook --> Company[Empresa y asistente]
  Company --> Contact[Contacto]
  Contact --> Conversation[Conversacion]
  Conversation --> Messages[Mensajes]
  Messages --> OpenAI[OpenAI Responses API]
  OpenAI --> Lead[Lead y pipeline]
  OpenAI --> Reply[Respuesta WhatsApp]
  Lead --> Brevo[Alertas Brevo]
```

El webhook usa credenciales exclusivamente servidor, valida HMAC con `WHATSAPP_APP_SECRET`, deduplica mensajes y conserva contexto por conversacion. No forma parte de la autenticacion de usuarios del panel.

## CRM

Los leads se organizan en `new`, `qualified`, `follow_up`, `demo`, `proposal`, `won` y `lost`. El panel permite lectura por membresia y cambio de etapa a roles comerciales mediante RLS y Server Action. Todas las mutaciones incluyen `company_id` en la condicion.

## RRHH

La base modular usa `hr_people`, `hr_requests` y `hr_evaluations`. Personas distingue colaboradores y candidatos; solicitudes cubre vacaciones, permisos, incapacidades, constancias, consultas y documentos. Las evaluaciones almacenan competencias, respuestas y resultados estructurados. Cualquier resumen de IA es material de apoyo y exige revision humana; no puede decidir contratacion ni inferir rasgos sensibles.

## Secretos

El navegador solo recibe variables `NEXT_PUBLIC_*`. `SUPABASE_SECRET_KEY`, Meta, OpenAI y Brevo permanecen en el runtime servidor. `.env.local` esta ignorado por Git.