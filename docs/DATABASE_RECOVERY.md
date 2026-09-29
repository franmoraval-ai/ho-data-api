# Recuperacion de base de datos

## Estado actual

Las migraciones versionadas comienzan con politicas RLS sobre tablas core que ya existian en el proyecto remoto. Por tanto, el historial actual puede actualizar la base enlazada, pero todavia no puede reconstruir una base vacia.

Las tablas legacy afectadas son:

- `companies`
- `company_members`
- `contacts`
- `assistants`
- `whatsapp_numbers`
- `conversations`
- `messages`
- `leads`
- `notification_recipients`
- `notifications`

No se debe crear una baseline a partir de tipos inferidos. Defaults, indices unicos, constraints, grants y relaciones deben proceder del catalogo PostgreSQL real.

## Captura de la baseline

Requisitos: Docker Desktop o Podman en ejecucion y Supabase CLI autenticada con el proyecto enlazado.

1. Exportar el esquema remoto a un archivo temporal fuera de `supabase/migrations`:

```bash
npx supabase db dump --linked --schema public --file supabase/current-public-schema.sql
```

2. Extraer exclusivamente el DDL de las diez tablas legacy, sus secuencias, constraints e indices. Excluir datos, funciones, grants y politicas creadas por las migraciones `202609250001` a `202609280007`.

3. Guardar el resultado como:

```text
supabase/migrations/202609240001_legacy_core_baseline.sql
```

4. Reconstruir una base local limpia y ejecutar toda la suite:

```bash
npx supabase db reset
npm run lint
npm run typecheck
npm test
npm run build
```

5. Comparar el esquema local con el remoto antes de modificar el historial remoto:

```bash
npx supabase db diff --linked
```

6. Como las tablas legacy ya existen en produccion, registrar la baseline como aplicada sin volver a ejecutar su DDL:

```bash
npx supabase migration repair 202609240001 --status applied --linked
npx supabase migration list
```

Eliminar `supabase/current-public-schema.sql` despues de extraer y validar la baseline. No debe confirmarse porque representa un snapshot operacional completo del esquema remoto.