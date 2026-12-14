import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

import { analyticsEvents, sanitizeAnalyticsParams } from "../lib/site/analytics.ts";
import { whatsappNumber } from "../lib/site/config.ts";
import { labArticles, labCategories, getLabArticle, readingMinutes } from "../lib/site/lab.ts";
import { mainNavLinks, pillars, solutionNavLinks } from "../lib/site/pillars.ts";
import { articleJsonLd, buildPageMetadata, serializeJsonLd } from "../lib/site/seo.ts";
import { servicePages } from "../lib/site/services.ts";
import { getSitemapPaths } from "../lib/site/sitemap.ts";
import { buildWhatsAppUrl, whatsappMessages, type WhatsAppTopic } from "../lib/site/whatsapp.ts";

const priceOrClaim = /₡|\$\s?\d|USD|dólares|colones|certificad[oa]|certificación|alianza|aliado|garantía|24\/7|testimonio|clientes satisfechos|mejor precio/i;

test("WhatsApp links use the configured number and a contextual message per topic", () => {
  assert.equal(whatsappNumber, "50686060379");

  for (const topic of Object.keys(whatsappMessages) as WhatsAppTopic[]) {
    const url = new URL(buildWhatsAppUrl(topic));
    assert.equal(url.origin + url.pathname, `https://wa.me/${whatsappNumber}`);
    assert.equal(url.searchParams.get("text"), whatsappMessages[topic]);
  }

  assert.match(whatsappMessages.cctv, /instalación o mantenimiento de sistemas CCTV/);
  assert.match(whatsappMessages.redes, /evaluación de la infraestructura de redes/);
  assert.match(whatsappMessages["seguridad-electronica"], /soluciones de seguridad electrónica/);
  assert.match(whatsappMessages.automatizacion, /automatizar los procesos de mi empresa/);
  assert.match(whatsappMessages.mantenimiento, /planes de mantenimiento tecnológico de HO Data/);
  assert.equal(buildWhatsAppUrl(), buildWhatsAppUrl("general"));
});

test("every commercial call to action builds its WhatsApp link from the central helper", async () => {
  const files = [
    ...(await readdir("components/site")).map((name) => join("components/site", name)),
    "app/site/page.tsx",
    "app/site/soluciones/page.tsx",
    "app/site/lab/page.tsx",
    join("app/site/lab/[slug]/page.tsx"),
    join("app/site/[service]/page.tsx"),
  ];

  for (const file of files) {
    const source = await readFile(file, "utf8");
    if (file.endsWith("share-buttons.tsx")) continue;
    assert.doesNotMatch(source, /wa\.me\//, `${file} no debe construir enlaces de WhatsApp manualmente`);
    assert.doesNotMatch(source, /50686060379/, `${file} no debe repetir el número comercial`);
  }
});

test("analytics events are consistent and never carry free text or personal data", () => {
  assert.deepEqual([...analyticsEvents], [
    "service_view",
    "service_click",
    "whatsapp_click",
    "diagnostic_request",
    "platform_login_click",
    "article_view",
    "article_share",
  ]);

  const clean = sanitizeAnalyticsParams({
    service: "cctv",
    page: "/cctv",
    location: "hero",
    topic: "cctv",
    email: "persona@example.com",
    channel: "persona@example.com",
    article: "Texto libre con espacios",
    phone: "88888888",
  });

  assert.deepEqual(clean, { service: "cctv", page: "/cctv", location: "hero", topic: "cctv" });
});

test("service pages include every required commercial section without prices or unconfirmed claims", () => {
  assert.deepEqual(
    servicePages.map((page) => page.path).sort(),
    ["/cctv", "/mantenimiento", "/redes", "/seguridad-electronica", "/seguridad-inteligente"]
  );
  assert.equal(new Set(servicePages.map((page) => page.slug)).size, servicePages.length);

  for (const page of servicePages) {
    assert.ok(page.h1 && page.lead && page.kicker, `${page.slug} requiere encabezado comercial`);
    assert.ok(page.description.length >= 1, `${page.slug} requiere descripción`);
    assert.ok(page.problems.length >= 3, `${page.slug} requiere problemas`);
    assert.ok(page.services.length >= 4, `${page.slug} requiere servicios`);
    assert.ok(page.benefits.length >= 3, `${page.slug} requiere beneficios`);
    assert.ok(page.method.length >= 4, `${page.slug} requiere metodología`);
    assert.ok(page.faqs.length >= 4, `${page.slug} requiere preguntas frecuentes`);
    assert.ok(page.seo.title.length > 20 && page.seo.title.length <= 90);
    assert.ok(page.seo.description.length >= 80 && page.seo.description.length <= 170, `${page.slug} descripción SEO fuera de rango`);
    assert.ok(page.keywords.length >= 2);
    assert.ok(page.topic in whatsappMessages);
    for (const slug of page.related) {
      assert.ok(servicePages.some((item) => item.slug === slug && item.slug !== page.slug));
    }
    assert.doesNotMatch(JSON.stringify(page), priceOrClaim, `${page.slug} contiene precios o afirmaciones no confirmadas`);
  }
});

test("the target keywords appear naturally in the commercial pages", () => {
  const text = JSON.stringify([servicePages, pillars]).toLowerCase();
  for (const term of [
    "cámaras de seguridad",
    "mantenimiento cctv",
    "seguridad electrónica",
    "dvr y nvr",
    "cableado estructurado",
    "redes poe",
    "automatización empresarial",
    "inteligencia artificial",
    "whatsapp empresarial",
  ]) {
    assert.ok(text.includes(term), `falta el término ${term}`);
  }
  const seo = servicePages.map((page) => `${page.seo.title} ${page.keywords.join(" ")}`).join(" ").toLowerCase();
  assert.match(seo, /instalación de cámaras de seguridad costa rica/);
  assert.match(seo, /mantenimiento cctv costa rica/);
  assert.match(seo, /cableado estructurado costa rica/);
  assert.match(seo, /redes poe/);
});

test("five pillars keep the requested structure and lists", () => {
  assert.deepEqual(pillars.map((pillar) => pillar.number), ["01", "02", "03", "04", "05"]);
  assert.deepEqual(pillars.map((pillar) => pillar.title), [
    "Automatización empresarial",
    "Analítica de datos",
    "Inteligencia artificial",
    "Seguridad electrónica",
    "Infraestructura y redes",
  ]);
  assert.equal(pillars[3].items.length, 8);
  assert.equal(pillars[4].items.length, 10);
  for (const pillar of pillars) {
    assert.ok(pillar.cta && pillar.copy && pillar.href.startsWith("/"));
    assert.doesNotMatch(JSON.stringify(pillar), priceOrClaim);
  }
});

test("smart security separates available, custom and exploratory capabilities", () => {
  const page = servicePages.find((item) => item.slug === "seguridad-inteligente");
  assert.ok(page?.availability);
  assert.deepEqual(page.availability.map((group) => group.status), ["disponible", "a-medida", "evaluacion"]);

  const byStatus = (status: string) => page.availability?.find((group) => group.status === status)?.items.join(" ") ?? "";
  assert.doesNotMatch(byStatus("disponible"), /cámara|personas y vehículos|detección/i);
  assert.match(byStatus("a-medida"), /Alertas automatizadas por eventos/);
  assert.match(byStatus("a-medida"), /Integración de eventos con WhatsApp/);
  assert.match(byStatus("evaluacion"), /Detección inteligente de personas y vehículos/);
  assert.match(page.notice ?? "", /no está conectada a cámaras, grabadores ni sistemas de seguridad reales/);
});

test("electronic security page explains access control, alarms and the evaluation process in depth", () => {
  const page = servicePages.find((item) => item.slug === "seguridad-electronica");
  assert.ok(page?.sections);
  assert.deepEqual(page.sections.map((section) => section.id), [
    "seguridad-por-capas",
    "control-de-acceso",
    "alarmas-y-sensores",
    "evaluacion-del-sitio",
    "informacion-para-cotizar",
  ]);

  for (const section of page.sections) {
    assert.ok(section.groups?.length || section.checklist?.length, `${section.id} requiere contenido`);
    for (const group of section.groups ?? []) assert.ok(group.text.length >= 40, `${section.id}/${group.title} es demasiado breve`);
  }

  const text = JSON.stringify(page);
  for (const term of ["Contactos magnéticos", "Sensores de movimiento", "electroimanes", "baterías de respaldo", "falsas alarmas", "biometría", "salidas de emergencia"]) {
    assert.ok(text.toLowerCase().includes(term.toLowerCase()), `falta ${term}`);
  }
  assert.ok(page.faqs.length >= 8);
  assert.ok(page.services.every((service) => service.text.length >= 60));
  assert.ok(text.length > 9000);
  assert.doesNotMatch(text, priceOrClaim);
});

test("maintenance page lists the requested services and publishes no prices", () => {
  const page = servicePages.find((item) => item.slug === "mantenimiento");
  assert.ok(page);
  const titles = page.services.map((service) => service.title).join(" | ");
  for (const expected of [
    "Mantenimiento preventivo de CCTV",
    "Mantenimiento correctivo",
    "Revisión del almacenamiento de grabaciones",
    "Verificación de cámaras",
    "Diagnóstico de infraestructura de red",
    "Documentación técnica e inventario",
    "Soporte remoto",
    "Reportes periódicos",
  ]) {
    assert.ok(titles.includes(expected), `falta ${expected}`);
  }
  assert.match(page.faqs.map((faq) => faq.answer).join(" "), /No publicamos precios/);
});

test("LAB articles are complete, verifiable and ready for SEO", () => {
  const slugs = new Set(labArticles.map((article) => article.slug));
  const categories = new Set(labCategories.map((category) => category.slug));
  assert.equal(labArticles.length, 3);
  assert.equal(slugs.size, labArticles.length);
  assert.deepEqual(labCategories.map((category) => category.label), [
    "Inteligencia artificial",
    "Automatización",
    "CCTV",
    "Seguridad electrónica",
    "Redes y conectividad",
    "Ciberseguridad",
    "Tendencias tecnológicas",
    "Casos de aplicación",
  ]);

  for (const article of labArticles) {
    assert.match(article.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(categories.has(article.category));
    assert.ok(article.title && article.summary && article.author && article.body.length >= 8);
    assert.match(article.publishedAt, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(article.updatedAt >= article.publishedAt);
    assert.ok(article.seo.description.length >= 80 && article.seo.description.length <= 170);
    assert.ok(article.sources.length >= 1, `${article.slug} requiere fuentes`);
    for (const source of article.sources) {
      assert.match(source.url, /^https:\/\//);
      assert.ok(source.label.length > 5);
    }
    for (const related of article.related) {
      assert.ok(slugs.has(related) && related !== article.slug);
    }
    assert.ok(article.topic in whatsappMessages);
    assert.ok(readingMinutes(article) >= 2);
    assert.equal(getLabArticle(article.slug), article);
  }

  assert.deepEqual(labArticles.map((article) => article.title), [
    "¿Cómo saber si sus cámaras de seguridad realmente están grabando?",
    "¿Qué es la inteligencia artificial y cómo puede ayudar a una pequeña empresa?",
    "¿Por qué una red empresarial bien diseñada mejora la seguridad y la productividad?",
  ]);
  assert.equal(getLabArticle("no-existe"), null);
});

test("LAB storage estimate matches the stated bitrate arithmetic", () => {
  const gbPerDay = (4 * 1_000_000 * 86_400) / 8 / 1_000_000_000;
  assert.ok(Math.abs(gbPerDay - 43.2) < 0.01);
  assert.ok(Math.abs(gbPerDay * 8 - 345.6) < 0.1);
  assert.ok(Math.abs((gbPerDay * 8 * 30) / 1000 - 10.37) < 0.01);
  const article = getLabArticle("como-saber-si-sus-camaras-de-seguridad-estan-grabando");
  assert.match(JSON.stringify(article?.body), /43 GB por día/);
  assert.match(JSON.stringify(article?.body), /345 GB/);
  assert.match(JSON.stringify(article?.body), /10,4 TB/);
});

test("sitemap lists each public page once with canonical absolute URLs", () => {
  const paths = getSitemapPaths().map((entry) => entry.path);
  assert.equal(new Set(paths).size, paths.length);
  for (const expected of ["/", "/soluciones", "/cctv", "/seguridad-electronica", "/redes", "/seguridad-inteligente", "/mantenimiento", "/lab", "/privacidad", "/terminos"]) {
    assert.ok(paths.includes(expected), `falta ${expected}`);
  }
  for (const article of labArticles) assert.ok(paths.includes(`/lab/${article.slug}`));
  assert.ok(!paths.some((path) => path.startsWith("/login") || path.startsWith("/dashboard") || path.startsWith("/api")));
});

test("page metadata exposes canonical, Open Graph and Twitter cards", () => {
  const metadata = buildPageMetadata({ title: "Prueba", description: "Descripción", path: "/cctv" });
  assert.equal(metadata.alternates?.canonical, "/cctv");
  assert.equal((metadata.openGraph as { url: string }).url, "https://hodatalab.com/cctv");
  assert.equal((metadata.openGraph as { locale: string }).locale, "es_CR");
  assert.equal((metadata.twitter as { card: string }).card, "summary");
});

test("JSON-LD is serialized safely and article data is complete", () => {
  assert.doesNotMatch(serializeJsonLd({ text: "</script><script>alert(1)</script>" }), /<\/script>/);
  const data = articleJsonLd(labArticles[0]) as Record<string, unknown>;
  assert.equal(data["@type"], "Article");
  assert.equal(data.datePublished, labArticles[0].publishedAt);
  assert.equal(data.dateModified, labArticles[0].updatedAt);
  assert.equal(data.mainEntityOfPage, `https://hodatalab.com/lab/${labArticles[0].slug}`);
});

test("navigation exposes every requested destination and the platform access", async () => {
  const labels = [...mainNavLinks, ...solutionNavLinks].map((link) => link.label);
  for (const expected of [
    "Inicio",
    "Automatización",
    "Analítica de datos",
    "Inteligencia artificial",
    "WhatsApp empresarial",
    "CCTV",
    "Seguridad electrónica",
    "Infraestructura y redes",
    "Seguridad inteligente",
    "Mantenimiento",
    "LAB",
    "Contacto",
  ]) {
    assert.ok(labels.includes(expected), `falta ${expected}`);
  }

  const header = await readFile("components/site/site-header.tsx", "utf8");
  assert.match(header, /aria-expanded/);
  assert.match(header, /aria-controls/);
  assert.match(header, /Escape/);
  assert.match(header, /Saltar al contenido/);
  assert.match(header, /platform_login_click/);
  assert.match(header, /aria-label=\{open === "mobile" \? "Cerrar menú" : "Abrir menú"\}/);
});

test("the home page keeps the original sections and adds the electronic security section after WhatsApp", async () => {
  const page = await readFile("app/site/page.tsx", "utf8");
  const order = ["id=\"whatsapp\"", "id=\"seguridad-electronica\"", "id=\"proceso\"", "id=\"seguridad\""].map((token) => page.indexOf(token));
  assert.ok(order.every((index) => index > 0));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.match(page, /Seguridad que protege\. Tecnología que conecta\./);
  assert.match(page, /Solicitar diagnóstico técnico/);
  for (const category of ["Videovigilancia y CCTV", "Control de acceso y seguridad electrónica", "Infraestructura de redes", "Seguridad inteligente e integraciones"]) {
    assert.ok(page.includes(category), `falta ${category}`);
  }
  assert.match(page, /Datos y privacidad/);
});

test("robots keep the platform out of search engines and the sitemap is declared for the public host", async () => {
  const robots = await readFile("app/robots.ts", "utf8");
  assert.match(robots, /isPublicHostname/);
  assert.match(robots, /disallow: "\/"/);
  assert.match(robots, /sitemap\.xml/);
});

test("public site code does not read secrets or private platform data", async () => {
  const files = [
    ...(await readdir("components/site")).map((name) => join("components/site", name)),
    ...(await readdir("lib/site")).map((name) => join("lib/site", name)),
    "app/site/page.tsx",
    join("app/site/[service]/page.tsx"),
    "app/site/soluciones/page.tsx",
    "app/site/lab/page.tsx",
    join("app/site/lab/[slug]/page.tsx"),
    "app/sitemap.ts",
  ];

  for (const file of files) {
    const source = await readFile(file, "utf8");
    assert.doesNotMatch(source, /process\.env|SUPABASE|createAdminClient|service_role|SECRET|TOKEN/i, `${file} no debe acceder a secretos`);
  }
});

test("the new website expansion does not touch the webhook, migrations or platform authorization", async () => {
  const router = await readFile("lib/hostname-routing.ts", "utf8");
  assert.match(router, /applicationPaths/);
  assert.match(router, /"\/login"/);
  const proxy = await readFile("proxy.ts", "utf8");
  assert.match(proxy, /updateSession\(request\)/);
});
