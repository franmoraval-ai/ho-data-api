# API de avisos operativos

La app de vigilancia debe registrar cada aviso despues de que Meta acepte el envio. Esta llamada no reemplaza el envio de WhatsApp; agrega el contexto que los webhooks de estado de Meta no incluyen.

## Configuracion

HO Data requiere estas variables solo en el servidor:

```dotenv
OPERATIONAL_NOTIFICATIONS_API_KEY=<clave aleatoria compartida con la app de vigilancia>
OPERATIONAL_NOTIFICATIONS_PHONE_NUMBER_ID=1277605688775376
```

La clave no debe incluirse en codigo fuente, registros ni respuestas HTTP.

## Solicitud

```http
POST /api/operational-notifications
Authorization: Bearer <OPERATIONAL_NOTIFICATIONS_API_KEY>
Content-Type: application/json
```

```json
{
  "whatsapp_message_id": "wamid.HBgL...",
  "message_text": "Alerta en acceso norte",
  "supervisor_name": "Nombre del supervisor",
  "recipient_name": "Central de monitoreo",
  "recipient_phone": "+50680000000",
  "site": "Puesto norte",
  "category": "Incidencia",
  "priority": "high",
  "sent_at": "2026-09-30T20:14:00Z"
}
```

`whatsapp_message_id` debe ser el valor `messages[0].id` devuelto por Meta al enviar el WhatsApp. `message_text` y `sent_at` son obligatorios. Los demas campos son opcionales. `priority` acepta `low`, `normal`, `high` o `critical` y usa `normal` por defecto.

## Respuestas y reintentos

- `201`: aviso registrado.
- `400`: JSON o campos invalidos; corregir antes de reintentar.
- `401`: clave incorrecta.
- `503`: configuracion o persistencia temporalmente no disponible.

La operacion es idempotente por `whatsapp_message_id`. La app puede reintentar respuestas `503` con espera incremental sin crear duplicados.