import { expect, test } from "@playwright/test";

// These tests call the real Supabase project configured in .env.local.
// They are skipped when it is not configured (for example in CI).
// They never create accounts: sign-up needs a real mailbox and sends e-mail.
const configured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);

test.describe("with the Supabase backend", () => {
  test.skip(!configured, "Supabase is not configured");

  test("the profile page requires sign-in and remembers where to return", async ({ page }) => {
    await page.goto("/perfil");
    await expect(page).toHaveURL(/\/entrar\?next=%2Fperfil$/);
    await expect(page.getByRole("heading", { level: 1, name: "Entrar" })).toBeVisible();
  });

  test("wrong credentials give one generic message", async ({ page }) => {
    await page.goto("/entrar");
    await page.getByLabel("E-mail").fill("ninguem-aqui@example.com");
    await page.getByLabel("Senha").fill("senha-errada-123");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.locator('[data-slot="alert"][role="alert"]')).toContainText("E-mail ou senha incorretos.");
  });

  test("an unknown developer id is not found", async ({ page }) => {
    await page.goto("/desenvolvedores/00000000-0000-4000-8000-000000000000");
    await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  });

  test("an expired recovery link explains what to do", async ({ page }) => {
    await page.goto("/redefinir-senha");
    await expect(page.getByText("Seu link expirou ou já foi usado.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Pedir novo link" })).toBeVisible();
  });

  test("an invalid confirmation link sends the user to sign-in with a message", async ({ page }) => {
    await page.goto("/auth/confirm?code=invalido&next=/perfil");
    await expect(page).toHaveURL(/\/entrar\?erro=link-invalido$/);
    await expect(page.locator('[data-slot="alert"][role="alert"]')).toContainText("inválido ou já expirou");
  });

  test("the confirmation route never redirects off-site", async ({ page }) => {
    await page.goto("/auth/confirm?code=invalido&next=https://evil.example");
    await expect(page).toHaveURL(/localhost:3100\/entrar/);
  });
});
