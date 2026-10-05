import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("public site presents the requested positioning and application entry point", async () => {
  const [layout, page] = await Promise.all([
    readFile("app/site/layout.tsx", "utf8"),
    readFile("app/site/page.tsx", "utf8"),
  ]);

  assert.match(layout, /HO Data \| Automatización, Datos e Inteligencia Artificial/);
  assert.match(layout, /openGraph/);
  assert.match(page, /Datos que impulsan decisiones\./);
  assert.match(page, /WhatsApp empresarial automatizado/);
  assert.match(page, /HO Data no es Meta, WhatsApp ni un representante oficial/);
  assert.match(page, /const platformPath = "\/login"/);
  assert.match(page, /mailto:ventas@hodatalab\.com/);
  assert.match(page, /mailto:soporte@hodatalab\.com/);
  assert.match(page, /mailto:info@hodatalab\.com/);
  assert.doesNotMatch(page, /mailto:francisco@hoseguridad\.com/);
  assert.doesNotMatch(page, /testimonio|certificad[oa]|clientes satisfechos/i);
});

test("Spanish legal pages expose structure without asserting unconfirmed identities", async () => {
  const [privacy, terms] = await Promise.all([
    readFile("app/site/privacidad/page.tsx", "utf8"),
    readFile("app/site/terminos/page.tsx", "utf8"),
  ]);

  assert.match(privacy, /Los Halcones del Oriente Seguridad Internacional/);
  assert.match(privacy, /3-101-633301/);
  assert.match(privacy, /mailto:admin@hodatalab\.com/);
  assert.match(privacy, /Vigente desde el 3 de octubre de 2026/);
  assert.match(privacy, /legislación aplicable de la República de Costa Rica/);
  assert.match(privacy, /San José, Santa Ana, Brasil, barrio Copey/);
  assert.match(privacy, /Información recopilada/);
  assert.match(privacy, /Derechos del usuario/);
  assert.match(terms, /Los Halcones del Oriente Seguridad Internacional/);
  assert.match(terms, /3-101-633301/);
  assert.match(terms, /mailto:admin@hodatalab\.com/);
  assert.match(terms, /Vigentes desde el 3 de octubre de 2026/);
  assert.match(terms, /leyes de la República de Costa Rica/);
  assert.match(terms, /San José, Santa Ana, Brasil, barrio Copey/);
  assert.match(terms, /Responsabilidades del cliente/);
  assert.match(terms, /Uso aceptable/);
});