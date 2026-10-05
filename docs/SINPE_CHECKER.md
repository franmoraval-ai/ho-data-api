# SINPE Checker

SINPE Checker correlates payment requests with bank notification emails from each company's own mailbox. It does not connect to bank accounts, store banking credentials, or persist complete email bodies.

## Configuration

Set these server-only environment variables locally and in Vercel:

```dotenv
SINPE_CREDENTIAL_ENCRYPTION_KEY=replace-with-32-random-bytes-in-base64
CRON_SECRET=replace-with-a-long-random-secret
```

Generate the encryption key once and keep the same value across deployments.
Changing it without rotating every saved connection makes existing mailbox
passwords unreadable.

The existing Supabase server variables are also required:

```dotenv
SUPABASE_URL=https://example.supabase.co
SUPABASE_SECRET_KEY=replace-with-service-role-secret
```

Never expose these values through `NEXT_PUBLIC_*` variables.

## Setup

```bash
npm install
npx supabase start
npx supabase db reset
npm test
npm run typecheck
```

An owner, administrator, or manager connects each receiving number at
`/settings/sinpe`. The form verifies the IMAP login before storing the app
password with AES-256-GCM encryption. Each connection is bound to the current
`company_id`; credentials are never selectable by authenticated browser clients.

Use an app password when the provider supports it. Never use the primary email
password. Gmail accounts must have IMAP access and two-step verification enabled
before creating an app password.

## Local cron test

Run the application and call the protected endpoint with the same secret configured in the environment:

```bash
npm run dev
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/sinpe-email
```

A successful response reports `mailboxes`, `scanned`, `processed`, `duplicates`, and `failed`. Failed messages remain unseen because an email is marked as processed only after its event has been persisted. A failure in one company's mailbox does not stop the remaining companies.

## Matching rules

Only pending, non-expired requests from the identified company with the exact amount are candidates. One candidate is paid atomically. Multiple candidates and unparseable emails require review. No candidates remain unmatched. Phone and name matches increase confidence but never override amount, tenant, status, or expiration checks.
