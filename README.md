# HO Data

Plataforma SaaS B2B multiempresa para WhatsApp, IA, CRM, automatizacion, analitica e integraciones.

## Requisitos

- Node.js compatible con Next.js 16
- Proyecto Supabase
- Aplicacion Meta WhatsApp Cloud API
- Cuenta OpenAI
- Cuenta Brevo

## Configuracion

1. Copiar `.env.example` como `.env.local`.
2. Completar las variables sin publicarlas ni agregarlas a Git.
3. Instalar dependencias:

```bash
npm install
```

4. Aplicar migraciones revisadas:

```bash
npx supabase link --project-ref <project-ref>
npx supabase db push --dry-run
npx supabase db push
```

5. Iniciar desarrollo:

```bash
npm run dev
```

## Seleccion de empresa en VS Code

Para elegir en terminal la empresa con la que vas a trabajar localmente:

```bash
npm run company:select
```

Para ver solo la lista de empresas registradas:

```bash
npm run company:list
```

El selector guarda la empresa elegida en `.vscode/company-context.json`.

## Pruebas iniciales HO Data Bike

Checklist minimo para iniciar pruebas con cliente en un ambiente productivo/staging:

1. Habilitar modulo `bike` para la empresa.
2. Confirmar al menos un numero de WhatsApp comercial activo para la empresa.
3. Configurar en el modulo Bike una plantilla Meta aprobada para recordatorios.
4. Registrar cliente con consentimiento explicito (`reminders_opt_in`) y telefono valido.
5. Crear una orden, marcarla como `delivered` y definir `next_maintenance_on` futuro.
6. Verificar que el cron de Vercel ejecute `GET /api/cron/bike-reminders` con `Authorization: Bearer CRON_SECRET`.

Smoke test manual:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://<tu-dominio>/api/cron/bike-reminders
```

Respuesta esperada:

- `claimed`: cantidad de recordatorios tomados por ejecucion.
- `sent`: cantidad enviada correctamente.
- `failed`: cantidad en revision manual.
- `manual_review`: coincidira con `failed` cuando se requiera verificacion humana.

## Validacion

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
```

## Documentacion

- [Arquitectura](docs/ARCHITECTURE.md)
- [Recuperacion de base de datos](docs/DATABASE_RECOVERY.md)
- [Estado de desarrollo](docs/DEVELOPMENT_STATUS.md)
- [API de avisos operativos](docs/OPERATIONAL_NOTIFICATIONS_API.md)

## Seguridad

El panel usa Supabase Auth, cookies SSR, membresias activas y RLS. Toda consulta operativa debe incluir `company_id`. `SUPABASE_SECRET_KEY` se usa exclusivamente en operaciones de servidor; las claves de Supabase, Meta, OpenAI, Brevo e integraciones nunca deben exponerse al navegador.

No modificar `app/api/webhook/route.ts` sin una necesidad explicita y pruebas de regresion.