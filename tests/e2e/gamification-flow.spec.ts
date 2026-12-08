import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

/**
 * Gamification in a real browser, against the real Supabase project: a developer with a
 * complete profile sees level, XP, missions and badges on /progresso, chooses a badge to
 * show, and a visitor sees only that badge (no XP, no level) on the public profile.
 * Throw-away users are created for the run and deleted afterwards.
 * Skipped when Supabase is not configured or the gamification migration is not applied.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const configured = Boolean(url && secretKey && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const admin = configured
  ? createClient(url!, secretKey!, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

const runId = randomUUID().slice(0, 8);
const password = `E2e-${randomUUID()}`;
const createdIds: string[] = [];
let ready = false;

async function makeUser(label: string, role: "developer" | "client") {
  const email = `e2e-g-${runId}-${label}@example.com`;
  const { data, error } = await admin!.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { role, display_name: `E2E ${label}`, age_declared: true, terms_version: "e2e" },
  });
  if (error || !data.user) throw new Error(`createUser ${label}: ${error?.message}`);
  createdIds.push(data.user.id);
  return { id: data.user.id, email };
}

async function signIn(page: Page, email: string) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL("**/perfil");
}

test.describe.configure({ mode: "serial" });

test.describe("gamification: progress and public badges", () => {
  test.skip(!configured, "Supabase is not configured");

  test.beforeAll(async () => {
    const probe = await admin!.from("badges").select("code").limit(1);
    ready = !probe.error;
  });

  test.afterAll(async () => {
    if (!admin) return;
    for (const id of createdIds) await admin.auth.admin.deleteUser(id);
  });

  test.beforeEach(({ isMobile }) => {
    test.skip(!ready, "Gamification migration is not applied to the Supabase project");
    test.skip(isMobile, "Journey runs on desktop only");
  });

  let developer: { id: string; email: string };

  test("a developer with a complete profile sees level, XP, missions and badges", async ({ page }) => {
    developer = await makeUser("dev", "developer");
    await admin!
      .from("profiles")
      .update({ bio: "Desenvolvedora em início de carreira, testando o perfil." })
      .eq("id", developer.id);

    await signIn(page, developer.email);
    await page.goto("/progresso");

    await expect(page.getByRole("heading", { level: 1, name: "Meu progresso" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Nível 1 · Iniciante" })).toBeVisible();
    await expect(page.getByText("50 XP", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("Faltam 50 XP para o nível 2 (Explorador).")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Missões (1 de 5)" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Medalhas (1 de 10)" })).toBeVisible();
    await expect(page.getByText("Não há desafios no momento.")).toBeVisible();

    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations).toEqual([]);
  });

  test("the developer chooses to show a badge and a visitor sees only that", async ({ page, browser }) => {
    await signIn(page, developer.email);
    await page.goto("/progresso");
    await page.getByRole("button", { name: "Mostrar no perfil" }).click();
    await expect(page.getByText("Medalha visível no seu perfil público.")).toBeVisible();

    const visitor = await browser.newContext();
    const visitorPage = await visitor.newPage();
    await visitorPage.goto(`/desenvolvedores/${developer.id}`);
    await expect(visitorPage.getByRole("heading", { name: "Medalhas" })).toBeVisible();
    await expect(visitorPage.getByText("Perfil completo")).toBeVisible();
    await expect(visitorPage.getByText(/\bXP\b/)).toHaveCount(0);
    await expect(visitorPage.getByText(/Nível \d/)).toHaveCount(0);
    const results = await new AxeBuilder({ page: visitorPage }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations).toEqual([]);
    await visitor.close();

    await page.getByRole("button", { name: "Ocultar do perfil" }).click();
    await expect(page.getByText("Medalha oculta do seu perfil público.")).toBeVisible();
  });

  test("a contractor and a visitor cannot reach the progress page", async ({ page }) => {
    await page.goto("/progresso");
    await expect(page).toHaveURL(/\/entrar/);

    const client = await makeUser("client", "client");
    await signIn(page, client.email);
    await page.goto("/progresso");
    await expect(page).toHaveURL(/\/meus-projetos/);
  });
});
