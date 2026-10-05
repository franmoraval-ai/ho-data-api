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