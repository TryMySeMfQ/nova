import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("public site", () => {
  test("home presents the product and the main calls to action", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
    await expect(
      page.getByRole("heading", { level: 1, name: "Seu talento merece uma oportunidade." }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Criar conta" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Entrar" }).first()).toBeVisible();
    await expect(page.getByRole("main")).toBeVisible();
  });

  test("home is honest about what is available and what is coming", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "O que já está disponível" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Em breve" })).toBeVisible();
    // No invented numbers or testimonials.
    await expect(page.getByText(/\b\d{2,}\s*(\+|mil|usuários|desenvolvedores|projetos)/i)).toHaveCount(0);
  });

  test("keyboard users can skip straight to the content", async ({ page, isMobile }) => {
    test.skip(isMobile, "Keyboard navigation is a desktop scenario");
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Pular para o conteúdo" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
  });

  test("navigates from home to the sign-up page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Criar conta" }).first().click();
    // The home hero renders WebGL in software here, so the click can take a while to be served.
    await expect(page).toHaveURL(/\/cadastro$/, { timeout: 20_000 });
    await expect(page.getByRole("heading", { level: 1, name: "Criar conta" })).toBeVisible();
  });

  test("terms and privacy are clearly marked as provisional", async ({ page }) => {
    for (const path of ["/termos", "/privacidade"]) {
      await page.goto(path);
      await expect(page.getByText("Versão provisória")).toBeVisible();
    }
  });

  test("unknown routes show a helpful 404", async ({ page }) => {
    await page.goto("/rota-que-nao-existe");
    await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Voltar para o início" })).toBeVisible();
  });

  test("a malformed developer id shows the not-found page", async ({ page }) => {
    await page.goto("/desenvolvedores/isto-nao-e-um-uuid");
    await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  });
});

test.describe("sign-up form validation (server-side)", () => {
  test("empty submission lists what is missing and focuses the alert", async ({ page }) => {
    await page.goto("/cadastro");
    await page.getByRole("button", { name: "Criar conta" }).click();

    const alert = page.locator('[data-slot="alert"][role="alert"]');
    await expect(alert).toContainText("Revise os campos destacados.");
    await expect(alert).toBeFocused();
    await expect(page.getByText("Você precisa declarar ter 18 anos ou mais.")).toBeVisible();
    await expect(page.getByText("Você precisa aceitar os termos e a política de privacidade.")).toBeVisible();
    await expect(page.getByText("Escolha como você vai usar a Nova.")).toBeVisible();
    await expect(page.getByLabel("E-mail")).toHaveAttribute("aria-invalid", "true");
  });

  test("a short password is rejected before reaching the backend", async ({ page }) => {
    await page.goto("/cadastro");
    await page.getByLabel("Nome de exibição").fill("Ana Souza");
    await page.getByLabel("E-mail").fill("ana@example.com");
    await page.getByLabel("Senha").fill("curta");
    await page.getByRole("radio", { name: /Sou desenvolvedor/ }).check();
    await page.getByRole("checkbox", { name: "Declaro ter 18 anos ou mais." }).check();
    await page.getByRole("checkbox", { name: /Li e aceito os/ }).check();
    await page.getByRole("button", { name: "Criar conta" }).click();

    await expect(page.getByText("Use pelo menos 10 caracteres.")).toBeVisible();
    // Values are kept, the password is not.
    await expect(page.getByLabel("Nome de exibição")).toHaveValue("Ana Souza");
    await expect(page.getByLabel("Senha")).toHaveValue("");
  });
});

test.describe("sign-in form validation", () => {
  test("an invalid e-mail is reported", async ({ page }) => {
    await page.goto("/entrar");
    await page.getByLabel("E-mail").fill("sem-arroba");
    await page.getByLabel("Senha").fill("qualquer");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByText("Informe um e-mail válido.")).toBeVisible();
  });
});

test.describe("accessibility (WCAG 2.2 AA, automated)", () => {
  // Automated checks find only part of the issues; manual review is still needed.
  for (const path of ["/", "/cadastro", "/entrar", "/recuperar-senha", "/termos", "/privacidade"]) {
    test(`no detectable violations on ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        results.violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
        })),
      ).toEqual([]);
    });
  }
});
