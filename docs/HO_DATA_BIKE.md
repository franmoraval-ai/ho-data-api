# HO Data Bike — MVP para talleres de una persona

## Estado
Implementación inicial en rama `feature/ho-data-bike`. **Sin despliegue**, sin SQL aplicado en Supabase y sin conexión a un taller real. Validar primero en staging.

## Reutilización confirmada
- Catálogo comercial: `business_services`, `service_categories`, `business_locations`.
- Agenda: `booking_resources`, `booking_availability_rules`, `booking_blackouts`, `appointments`.
- Reservaciones por WhatsApp: `booking_whatsapp_sessions`, `lib/booking/whatsapp-service.ts`.
- Autenticación/RBAC/RLS y menú de módulos por empresa.

## Funcionalidad nueva
- Producto `ho-data-bike`, plantilla `taller-bicicletas` y módulo `bike`.
- Cliente con teléfono normalizado y consentimiento de avisos.
- Una o muchas bicicletas por cliente; expediente e historial.
- Órdenes con estados recibida, en proceso, lista, entregada y cancelada; costo y fecha preventiva.
- Vinculación opcional a servicio del catálogo y cita existente.
- Cola automática de recordatorios al entregar una orden con fecha de revisión.
- Configuración por empresa del número WhatsApp y nombre/código de plantilla Meta.

## Puesta en marcha controlada
1. Revisar el diff, código, contratos RLS y migración nueva. La migración presupone que las anteriores ya están aplicadas.
2. `npm install`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run build`.
3. `npx supabase db push --dry-run` y revisar SQL. **No hacer db push en producción sin aprobación expresa**.
4. Aplicar en staging y verificar aislamiento de datos entre dos compañías, RLS con `owner` y `viewer`, relaciones cruzadas, duplicados y concurrencia de la agenda.
5. Crear empresa piloto usando la plantilla `taller-bicicletas`. Asignar su dueño como `owner`.
6. Configurar **un solo recurso** en Reservaciones: el dueño. Establecer horarios, bloqueos, servicios y duración real por tipo de trabajo. En WhatsApp el motor existente ya atiende intenciones de reservar; probarlo con el número del cliente.
7. Dar de alta clientes y bicicletas sin datos sensibles innecesarios. Registrar consentimiento explícito y su comprobante fuera de WhatsApp si corresponde.
8. Configurar una plantilla de WhatsApp aprobada **sin variables**, en la categoría que Meta determine, con el texto y el idioma exactos. Verificar política de Meta, costos y tasa de entrega. Configurar integración comercial activa por la empresa.
9. Dejar `bike_reminder_settings.enabled=false` hasta terminar las pruebas. Un scheduler externo puede llamar `GET /api/cron/bike-reminders` con `Authorization: Bearer CRON_SECRET`; configurar horario diario y monitoreo solo tras aprobación.
10. Probar flujo de extremo a extremo con cliente ficticio y un número de prueba.

## Limitaciones deliberadas
- La recepción WhatsApp y la reserva de citas reutilizan el motor actual, pero **el bot todavía no crea ni asocia automáticamente el expediente Bike**. El dueño lo crea desde el panel; vincula manualmente la cita.
- El recordatorio es una recomendación por **fecha indicada manualmente** por el mecánico; no interpreta kilometraje, horas de suspensión, desgaste ni historial automáticamente.
- El despacho cron no reintenta envíos ambiguos, para evitar duplicados; marca `failed` y exige revisión manual. Añadir recuperación segura, tracking de entrega y registro de eventos antes de escalar.
- Se requiere evidencia de consentimiento vigente. La casilla solo documenta la afirmación del operador; no sustituye conservar evidencia verificable.
- No incorpora inventario, facturación, portal público, fotos ni diagnóstico por IA.
- La disponibilidad actual se basa en franjas de reserva, no en ocupación por bicicletas almacenadas durante varios días. Definir junto al dueño si la cita corresponde a recepción del equipo o a ejecución de reparación.
- El conteo del panel corresponde a los últimos registros consultados, con límites para reducir carga.

## Seguridad
La aplicación no debe mandar expedientes personales por WhatsApp sin verificar identidad. Cada tabla tiene `company_id`, FKs compuestas y RLS; los envíos server-only usan tokens cifrados. Nunca copiar secretos a Git ni desactivar validación HMAC del webhook.

## Verificación pendiente
La escritura mediante GitHub no ejecuta pruebas locales ni migrations. Antes de merge, revisar CI de GitHub, migración en staging, comportamiento de un número WhatsApp real y configuración de cron.
