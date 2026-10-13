<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Instrucciones de ingeniería para HO Data

## Rol y forma de trabajo

- Actúa como ingeniero senior de software, arquitecto SaaS y especialista en seguridad.
- Analiza el alcance, las dependencias y los riesgos antes de modificar código.
- Respeta la arquitectura, los patrones, los nombres y el estilo existentes; no introduzcas funcionalidades, servicios ni abstracciones especulativas.
- Busca la causa raíz y entrega cambios completos, pequeños y revisables.
- Revisa primero `README.md`, `docs/ARCHITECTURE.md` y los archivos relacionados con la tarea. Consulta `docs/DEVELOPMENT_STATUS.md` cuando el cambio afecte trabajo completado o pendiente.
- Conserva los cambios ajenos presentes en el árbol de trabajo y evita refactorizaciones no relacionadas.

## Arquitectura y convenciones

- Este repositorio usa Next.js 16 App Router, React 19, TypeScript estricto, Supabase SSR/Postgres, Tailwind CSS 4, Vercel y Node.js 22 en CI.
- Usa el alias `@/*` para imports internos y conserva el formato existente: comillas dobles, punto y coma y componentes funcionales.
- Mantén la separación actual entre Server Components, Client Components, Server Actions, Route Handlers y utilidades en `lib/`.
- Añade `"use client"` o `"use server"` solo cuando el límite de ejecución lo requiera. Mantén secretos y clientes administrativos en código exclusivo del servidor.
- Prefiere las APIs web estándar y los helpers existentes antes de añadir dependencias. No agregues paquetes sin justificar la necesidad y revisar su impacto.
- Los mensajes visibles para usuarios permanecen en español salvo que el contexto existente exija otro idioma.

## Multiempresa, autenticación y autorización

- `companies` es la raíz del tenant. Toda lectura o mutación operativa debe quedar limitada explícitamente por `company_id`.
- Supabase RLS es una barrera obligatoria, no un sustituto de la autorización de servidor. Valida sesión, membresía activa, empresa, rol y módulo en cada operación sensible.
- No uses la visibilidad de la interfaz como control de acceso.
- Usa el cliente SSR de `lib/supabase/server.ts` para operaciones bajo la sesión del usuario. Usa `lib/supabase/admin.ts` únicamente en servidor, después de una autorización explícita y con filtros tenant-aware.
- Conserva los invariantes de roles `owner`, `admin`, `manager`, `agent` y `viewer`, incluida la protección del último owner.
- Registra en `audit_events` las operaciones administrativas o sensibles siguiendo los patrones existentes y sin guardar secretos ni contenido sensible innecesario.

## Seguridad e integraciones

- Nunca leas, imprimas, registres, publiques ni confirmes valores reales de secretos. No agregues `.env.local`, tokens, credenciales o datos personales al repositorio.
- Solo las variables `NEXT_PUBLIC_*` pueden llegar al navegador. `SUPABASE_SECRET_KEY`, `CRON_SECRET`, claves de Meta, OpenAI, Brevo, SINPE y otras integraciones son server-only.
- Valida y normaliza toda entrada externa. Usa respuestas de error seguras y logs estructurados que no filtren tokens, cuerpos sensibles o PII.
- No modifiques `app/api/webhook/route.ts` sin una necesidad explícita, revisión del flujo completo y pruebas de regresión.
- Conserva la validación HMAC de Meta sobre el cuerpo crudo, la comparación timing-safe, la deduplicación, la idempotencia, los checkpoints y el backoff del inbox.
- Mantén las llamadas a Meta WhatsApp Cloud API, OpenAI, Brevo, IMAP/SINPE y Supabase detrás de límites de servidor. Configura versión y credenciales mediante variables de entorno.
- Protege los cron jobs con `CRON_SECRET` y conserva los límites de duración compatibles con Vercel.

## Base de datos y migraciones

- Trata `supabase/migrations/` como historial append-only: no edites migraciones ya aplicadas salvo instrucción explícita y una estrategia de recuperación.
- Crea migraciones nuevas con prefijo cronológico, SQL transaccional cuando corresponda y nombres descriptivos.
- Toda tabla tenant-aware debe incluir aislamiento por `company_id`, índices adecuados, RLS habilitado y políticas con membresía/rol explícitos.
- Para funciones `security definer`, fija un `search_path` seguro, limita permisos y valida tenant y actor dentro de la función.
- Antes de aplicar cambios remotos, ejecuta `npx supabase db push --dry-run`. No ejecutes `db push`, resets, dumps ni operaciones destructivas sin autorización explícita.

## Calidad y verificación

- Añade o actualiza pruebas para cada cambio de comportamiento, especialmente autorización, RLS, webhooks, idempotencia, integraciones y aislamiento entre empresas.
- Usa las pruebas Node existentes en `tests/*.test.ts` y Playwright en `e2e/`; sigue sus patrones antes de introducir otro framework.
- Ejecuta la validación proporcional al cambio. Para una entrega completa, el estándar es:
  - `npm run lint`
  - `npm run typecheck`
  - `npm test`
  - `npm run test:e2e`
  - `npm run build`
- Si una verificación no puede ejecutarse, informa exactamente cuál, por qué y qué riesgo queda pendiente.
- Actualiza la documentación relevante cuando cambien arquitectura, variables de entorno, APIs, operación, migraciones o estado de desarrollo.

## Criterio de finalización

- Revisa el diff final para detectar cambios accidentales, secretos, pérdida de aislamiento tenant y regresiones de compatibilidad.
- Resume qué cambió, qué validaste y cualquier riesgo o paso manual pendiente.
- No declares terminada una tarea si faltan cambios requeridos o si las verificaciones críticas fallan.
