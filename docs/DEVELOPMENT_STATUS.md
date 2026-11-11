# HO Data - Estado de desarrollo

Actualizado: 2026-11-10

## Completado

- Autenticacion Supabase SSR por cookies con login, logout y proxy de sesion.
- Recuperacion de contraseña mediante callback PKCE y renovacion clara de enlaces vencidos.
- Autorizacion servidor mediante membresia activa, empresa, rol y tipo de panel.
- Panel interno separado del dashboard configurable de cada cliente.
- Prospectos, pipeline CRM y ficha 360 de clientes.
- Ciclo de vida empresarial: `prospect`, `qualified`, `customer`, `paused`, `churned`.
- Gestion reversible y auditada de clientes activos, pausados y finalizados.
- Catalogos de productos y modulos con asignaciones por empresa y RLS.
- Configurador de productos y dashboard por cliente.
- Sidebar, accesos y rutas de modulo generados desde Supabase.
- Pipeline de siete etapas con busqueda, filtro y cambio seguro de etapa.
- Archivo y restauracion de oportunidades sin eliminar su historial comercial relacionado.
- Archivo y restauracion de contactos, con reactivacion automatica al recibir un nuevo mensaje.
- Eliminacion definitiva de contactos archivados y sus mensajes, conversaciones, oportunidades, alertas y payloads webhook vinculados.
- Bandeja de conversaciones con lista, mensajes y contexto de contacto/lead.
- Cierre auditado de conversaciones con bandejas separadas para operacion activa e historial.
- Directorio de usuarios visible para `owner` y `admin` mediante RPC protegida.
- Invitacion, activacion y cambio de rol mediante Supabase Admin y RPC tenant-aware.
- Proteccion contra perdida del ultimo `owner` activo.
- Analitica interna con leads, conversion, conversaciones y clientes activos.
- Catalogo interno de productos e historial real de notificaciones.
- Eliminacion definitiva de notificaciones por administradores, con confirmacion y auditoria sin contenido sensible.
- Base RRHH multiempresa para colaboradores/candidatos, solicitudes y evaluaciones.
- Metricas RRHH reales cuando el modulo esta habilitado.
- Operacion RRHH para personas, solicitudes y evaluaciones con revision humana.
- Expediente RRHH editable con identidad laboral, contacto, puesto, ingreso y estado.
- Documentos RRHH privados por expediente con carga validada, descarga temporal y eliminacion.
- Widgets analiticos configurables y validados para RRHH y Analitica.
- Pruebas contractuales de RBAC, RLS, widgets y firma webhook.
- CI para lint, tipos, pruebas y build en cada push o pull request.
- Validacion de firma Meta corregida para usar `WHATSAPP_APP_SECRET`.
- Inbox durable del webhook con deduplicacion, claims atomicos y backoff de hasta ocho intentos.
- Reanudacion de intentos parciales con checkpoint de la respuesta WhatsApp enviada.
- Retry de webhooks bloqueados mediante cron protegido por `CRON_SECRET`.
- Consola interna de webhooks con estado, errores y reintento manual para roles de gestion.
- Monitoreo de entregas WhatsApp (`sent`, `delivered`, `read`, `failed`) con detalle operativo enviado por la aplicacion de origen.
- HO Seguridad incorporado como cliente con canal de notificaciones, sin asistente, respuestas automaticas ni creacion de leads.
- Modulo privado de entregas WhatsApp con texto, supervisor, destinatario, sitio, categoria y prioridad aislados por cliente.
- API autenticada e idempotente para registrar avisos operativos sin aceptar identificadores de empresa del consumidor.
- Auditoria persistente y consultable de accesos empresariales y archivo comercial.
- Server Actions compatibles con Next 16, sin exports runtime no asincronos.
- Respuesta WhatsApp, IA, CRM y alertas Brevo conservados.
- HO Data Bike disponible como modulo con expedientes, bicicletas, ordenes y recordatorios de mantenimiento.
- Cron de recordatorios Bike registrado para ejecucion recurrente en Vercel (`/api/cron/bike-reminders`).

## En progreso

- Baseline reproducible de las tablas core anteriores al historial de migraciones.
- El catalogo remoto ya fue contrastado con `supabase gen types`; falta capturar y validar el DDL exacto.

## Pendiente

- Widgets y metricas especificos para cada producto/modulo.
- Vista operativa de automatizaciones distintas al inbox de webhooks.
- Pruebas de integracion RLS contra una base local o proyecto de staging.
- Pruebas de navegador para flujos autenticados de invitaciones y RRHH.
- Baseline SQL validada mediante `supabase db reset` en una base local limpia.
- Drag and drop opcional del pipeline; actualmente usa selector accesible sin dependencias.

## Bloqueos

- Docker o Podman no esta disponible para capturar el DDL con `supabase db dump` ni ejecutar `supabase db reset`.

## Migraciones pendientes

Ninguna. Las siguientes migraciones estan aplicadas en el proyecto Supabase vinculado:

- `202609250001_panel_read_policies.sql`
- `202609280001_company_lifecycle.sql`
- `202609280002_product_module_catalog.sql`
- `202609280003_lead_update_policy.sql`
- `202609280004_company_member_directory.sql`
- `202609280005_hr_foundation.sql`
- `202609280006_company_member_management.sql`
- `202609280007_internal_company_bootstrap.sql`
- `202609290001_webhook_event_inbox.sql`
- `202609290002_webhook_reply_checkpoint.sql`
- `202609290003_administrative_audit_log.sql`
- `202609290004_hr_person_documents.sql`
- `202609290005_fix_member_audit_role.sql`
- `202609290006_lead_archiving.sql`
- `202609290007_contact_archiving.sql`
- `202609290008_conversation_closing.sql`
- `202609290009_company_lifecycle_management.sql`
- `202609290010_notification_deletion.sql`
- `202609290011_contact_permanent_deletion.sql`
- `202609300001_whatsapp_delivery_monitoring.sql`
- `202609300002_ho_seguridad_client_classification.sql`
- `202609300003_backfill_whatsapp_delivery_events.sql`
- `202609300004_fix_delivery_event_backfill.sql`
- `202609300005_ho_seguridad_delivery_module.sql`
- `202609300006_operational_notification_details.sql`

## Archivos modificados

- Auth y autorizacion: `lib/auth.ts`, `lib/dashboard-modules.ts`, `proxy.ts`.
- Permisos, Admin y analitica: `lib/permissions.ts`, `lib/supabase/admin.ts`, `lib/module-analytics.ts`.
- Panel: `app/(panel)/**`, `components/app-sidebar.tsx`.
- UI compartida: `components/module-icon.tsx`, `components/stat-card.tsx`, `app/globals.css`.
- Seguridad y resiliencia webhook: `app/api/webhook/**`, `lib/webhook/**`.
- Avisos operativos: `app/api/operational-notifications/**`, `lib/operational-notifications.ts`.
- Base de datos: `supabase/migrations/*.sql`.
- Configuracion: `.gitignore`.

## Validacion actual

- `npm run lint`: correcto.
- `npm run build`: correcto; 23/23 paginas generadas.
- `npm test`: 46 pruebas correctas.
- `npm run typecheck`: correcto.
- `supabase migration list`: 25 migraciones locales y remotas sincronizadas.
- `supabase db push --dry-run`: ejecutar antes de cualquier migracion futura.