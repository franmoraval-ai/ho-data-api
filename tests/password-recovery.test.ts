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
  assert.match(callback, /router\.replace\("\/reset-password"\)/);
  assert.match(passwordForm, /href="\/forgot-password"/);
  assert.match(passwordForm, /Solicitar un enlace nuevo/);
});