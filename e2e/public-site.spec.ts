import { expect, test, type Page } from "@playwright/test";

// El host público activa las reescrituras de proxy.ts; *.localhost resuelve a loopback en Chromium.
test.use({ baseURL: "http://hodatalab.localhost:3100" });

const pages = ["/", "/soluciones", "/cctv", "/seguridad-electronica", "/redes", "/seguridad-inteligente", "/mantenimiento", "/lab", "/lab/como-saber-si-sus-camaras-de-seguridad-estan-grabando"];

async function collectConsoleErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

for (const path of pages) {
  test(`public page ${path} renders one h1, no console errors and no horizontal overflow`, async ({ page }) => {
    const errors = await collectConsoleErrors(page);
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("main#contenido")).toHaveCount(1);
    await expect(page.locator("header.site-header")).toBeVisible();
    await expect(page.locator("footer.site-footer")).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    const missingAlt = await page.locator("img:not([alt])").count();
    expect(missingAlt).toBe(0);
    expect(errors).toEqual([]);
  });
}

test("service pages keep the contextual WhatsApp message and the platform login", async ({ page }) => {
  await page.goto("/cctv");
  const link = page.getByRole("link", { name: "Consultar por WhatsApp" }).first();
  const href = (await link.getAttribute("href")) ?? "";
  expect(href).toContain("https://wa.me/50686060379?text=");
  expect(decodeURIComponent(href)).toContain("instalación o mantenimiento de sistemas CCTV");
  await expect(link).toHaveAttribute("rel", /noopener/);

  const login = page.getByRole("link", { name: /Ingresar/ }).first();
  await expect(login).toHaveAttribute("href", "/login");
});

test("FAQ entries expand with the keyboard", async ({ page }) => {
  await page.goto("/redes");
  const summary = page.locator("details summary").first();
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("details").first()).toHaveAttribute("open", "");
});

test("navigation is operable from the keyboard and closes with Escape", async ({ page }, testInfo) => {
  await page.goto("/");
  const isMobile = testInfo.project.name.startsWith("mobile");

  const skip = page.getByRole("link", { name: "Saltar al contenido" });
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();

  if (isMobile) {
    const toggle = page.getByRole("button", { name: "Abrir menú" });
    await toggle.click();
    await expect(page.getByRole("button", { name: "Cerrar menú" })).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator(".nav-mobile").getByRole("link", { name: "Mantenimiento" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".nav-mobile")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Abrir menú" })).toBeFocused();
  } else {
    const trigger = page.getByRole("button", { name: "Soluciones" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator(".nav-panel").getByRole("link", { name: "CCTV" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(trigger).toBeFocused();
  }
});

test("mobile menu navigates to a commercial page", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("mobile"), "Solo aplica al menú móvil");
  await page.goto("/");
  await page.getByRole("button", { name: "Abrir menú" }).click();
  await page.locator(".nav-mobile").getByRole("link", { name: "Infraestructura y redes" }).click();
  await expect(page).toHaveURL(/\/redes$/);
  await expect(page.locator("h1")).toContainText("red bien diseñada");
});

test("home keeps the five pillars and the electronic security section", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".pillar-card")).toHaveCount(5);
  await expect(page.getByRole("heading", { name: "Seguridad que protege. Tecnología que conecta." })).toBeVisible();
  await expect(page.locator(".security-category-grid li")).toHaveCount(4);
});

test("smart security separates what exists today from custom and exploratory work", async ({ page }) => {
  await page.goto("/seguridad-inteligente");
  await expect(page.locator(".availability-card")).toHaveCount(3);
  await expect(page.getByText("no está conectada a cámaras, grabadores ni sistemas de seguridad reales")).toBeVisible();
});

test("LAB filters by category and article exposes sources and sharing", async ({ page }) => {
  await page.goto("/lab?categoria=cctv");
  await expect(page.locator(".lab-card")).toHaveCount(1);
  await page.goto("/lab?categoria=ciberseguridad");
  await expect(page.getByText("Aún no hay artículos en esta categoría")).toBeVisible();

  await page.goto("/lab/por-que-una-red-empresarial-bien-disenada-mejora-seguridad-y-productividad");
  await expect(page.getByRole("heading", { name: "Fuentes y referencias" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copiar enlace" })).toBeVisible();
  await expect(page.getByRole("link", { name: "WhatsApp", exact: true }).first()).toBeVisible();
});

test("analytics events are published without personal data", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __events: unknown[] }).__events = [];
    window.addEventListener("hodata:analytics", (event) => (window as unknown as { __events: unknown[] }).__events.push((event as CustomEvent).detail));
  });
  await page.goto("/cctv");
  await page.getByRole("link", { name: "Solicitar diagnóstico técnico" }).first().evaluate((node) => node.addEventListener("click", (event) => event.preventDefault()));
  await page.getByRole("link", { name: "Solicitar diagnóstico técnico" }).first().click();

  const events = await page.evaluate(() => (window as unknown as { __events: { name: string; params: Record<string, string> }[] }).__events);
  expect(events.map((event) => event.name)).toEqual(expect.arrayContaining(["service_view", "diagnostic_request"]));
  expect(JSON.stringify(events)).not.toMatch(/@|wa\.me|\d{8}/);
});
