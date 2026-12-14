import assert from "node:assert/strict";
import test from "node:test";

import {
  getApplicationOrigin,
  getCanonicalPublicPath,
  getPublicRewrite,
  isApplicationPath,
  isPublicHostname,
  normalizeHostname,
} from "../lib/hostname-routing.ts";

test("public hosts are normalized without affecting previews or local development", () => {
  assert.equal(normalizeHostname("WWW.HODATALAB.COM:443"), "www.hodatalab.com");
  assert.equal(isPublicHostname("hodatalab.com"), true);
  assert.equal(isPublicHostname("www.hodatalab.com"), true);
  assert.equal(isPublicHostname("hodatalab.localhost:3000"), true);
  assert.equal(isPublicHostname("app.hodatalab.com"), false);
  assert.equal(isPublicHostname("localhost:3000"), false);
  assert.equal(isPublicHostname("ho-data-preview.vercel.app"), false);
  assert.equal(
    getApplicationOrigin("hodatalab.localhost:3000", "http://hodatalab.localhost:3000"),
    "http://app.localhost:3000"
  );
  assert.equal(
    getApplicationOrigin("hodatalab.com", "https://hodatalab.com"),
    "https://app.hodatalab.com"
  );
});

test("only public website pages are internally rewritten", () => {
  assert.equal(getPublicRewrite("/"), "/site");
  assert.equal(getPublicRewrite("/privacidad"), "/site/privacidad");
  assert.equal(getPublicRewrite("/terminos"), "/site/terminos");
  assert.equal(getPublicRewrite("/api/webhook"), null);
  assert.equal(getPublicRewrite("/auth/callback"), null);
  assert.equal(getCanonicalPublicPath("/site"), "/");
  assert.equal(getCanonicalPublicPath("/site/privacidad"), "/privacidad");
  assert.equal(getCanonicalPublicPath("/site/terminos"), "/terminos");
  assert.equal(getCanonicalPublicPath("/site/unknown"), null);
});

test("commercial pages and LAB articles are exposed without the internal prefix", () => {
  for (const path of ["/soluciones", "/cctv", "/seguridad-electronica", "/redes", "/seguridad-inteligente", "/mantenimiento", "/lab"]) {
    assert.equal(getPublicRewrite(path), `/site${path}`);
    assert.equal(getCanonicalPublicPath(`/site${path}`), path);
  }
  assert.equal(getPublicRewrite("/lab/como-saber-si-sus-camaras"), "/site/lab/como-saber-si-sus-camaras");
  assert.equal(getCanonicalPublicPath("/site/lab/como-saber-si-sus-camaras"), "/lab/como-saber-si-sus-camaras");
  assert.equal(getPublicRewrite("/lab/../login"), null);
  assert.equal(getPublicRewrite("/lab/Invalid_Slug"), null);
  assert.equal(getPublicRewrite("/lab/a/b"), null);
  assert.equal(isApplicationPath("/cctv"), false);
  assert.equal(isApplicationPath("/lab"), false);
});

test("platform paths can move from the public host without changing their paths", () => {
  assert.equal(isApplicationPath("/login"), true);
  assert.equal(isApplicationPath("/modules/expedientes"), true);
  assert.equal(isApplicationPath("/api/webhook"), false);
  assert.equal(isApplicationPath("/auth/callback"), false);
  assert.equal(isApplicationPath("/reset-password"), false);
  assert.equal(isApplicationPath("/privacy"), false);
  assert.equal(isApplicationPath("/data-deletion"), false);
});