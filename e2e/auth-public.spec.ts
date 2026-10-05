import { expect, test } from "@playwright/test";

test("login exposes the expected access controls", async ({ page }) => {
  await page.goto("/login");

  await expect(page.getByRole("heading", { name: "Bienvenido de nuevo" })).toBeVisible();
  await expect(page.getByLabel("Correo electrónico")).toBeVisible();
  await expect(page.getByLabel("Contraseña")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ingresar" })).toBeVisible();
});

test("login prevents an empty submission in the browser", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Ingresar" }).click();

  await expect(page.getByLabel("Correo electrónico")).toBeFocused();
  await expect(page.getByLabel("Correo electrónico")).toHaveJSProperty("validity.valid", false);
  await expect(page).toHaveURL(/\/login$/);
});

test("password recovery navigation works in both directions", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "¿Olvidaste tu contraseña?" }).click();

  await expect(page.getByRole("heading", { name: "Cambiar contraseña" })).toBeVisible();
  await expect(page).toHaveURL(/\/forgot-password$/, { timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Enviar enlace" })).toBeVisible();

  await page.getByRole("link", { name: "Volver al inicio de sesión" }).click();
  await expect(page.getByRole("heading", { name: "Bienvenido de nuevo" })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
});