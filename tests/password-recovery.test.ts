import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("password recovery exchanges credentials through the auth callback", async () => {
  const [action, callback, passwordForm] = await Promise.all([
    readFile("app/forgot-password/actions.ts", "utf8"),
    readFile("app/auth/callback/callback-client.tsx", "utf8"),
    readFile("app/reset-password/password-form.tsx", "utf8"),
  ]);

  assert.match(action, /redirectTo: `\$\{protocol\}:\/\/\$\{host\}\/auth\/callback`/);
  assert.match(callback, /exchangeCodeForSession\(code\)/);
  assert.match(callback, /router\.replace\(`\/reset-password\?flow=\$\{flow\}`\)/);
  assert.match(passwordForm, /href="\/forgot-password"/);
  assert.match(passwordForm, /Solicitar un enlace nuevo/);
});

test("hosted auth redirects use the canonical production domain", async () => {
  const config = await readFile("supabase/config.toml", "utf8");

  assert.match(config, /site_url = "https:\/\/app\.hodatalab\.com"/);
  assert.match(config, /"https:\/\/app\.hodatalab\.com\/auth\/callback"/);
  assert.match(config, /"https:\/\/app\.hodatalab\.com\/reset-password"/);
  assert.match(config, /"https:\/\/hodatalab\.com\/auth\/callback"/);
  assert.match(config, /"https:\/\/hodatalab\.com\/reset-password"/);
});

test("workspace invitations require password creation before login", async () => {
  const [inviteAction, callback, callbackPage, passwordPage, passwordForm, loginPage] =
    await Promise.all([
      readFile("app/(panel)/settings/users/actions.ts", "utf8"),
      readFile("app/auth/callback/callback-client.tsx", "utf8"),
      readFile("app/auth/callback/page.tsx", "utf8"),
      readFile("app/reset-password/page.tsx", "utf8"),
      readFile("app/reset-password/password-form.tsx", "utf8"),
      readFile("app/login/page.tsx", "utf8"),
    ]);

  assert.match(
    inviteAction,
    /const redirectTo = `\$\{protocol\}:\/\/\$\{host\}\/auth\/callback\?flow=invite`/
  );
  assert.match(callback, /searchParams\.get\("flow"\) === "invite"/);
  assert.match(callback, /reset-password\?flow=\$\{flow\}/);
  assert.match(callbackPage, /Validando tu invitación/);
  assert.match(passwordPage, /Completar invitación/);
  assert.match(passwordForm, /login\?invite=success/);
  assert.match(loginPage, /Cuenta configurada\. Ya puedes iniciar sesión\./);
});
