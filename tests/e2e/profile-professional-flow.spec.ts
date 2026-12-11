import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

/**
 * Professional profile of a developer in a real browser, against the real Supabase project (spec 4.2):
 * the developer fills the fields in /perfil -> a visitor sees them on the public profile -> invalid
 * values are refused -> a contractor has no such section. Throw-away users, deleted afterwards.
 * Skipped when Supabase is not configured or migration 20261211100000_profile_professional.sql is missing.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const configured = Boolean(url && secretKey && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const admin = configured
  ? createClient(url!, secretKey!, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

const WCAG = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const runId = randomUUID().slice(0, 8);
const password = `E2e-${randomUUID()}`;
const createdIds: string[] = [];
let ready = false;

type Account = { id: string; email: string; name: string };

async function makeUser(label: string, role: "developer" | "client"): Promise<Account> {
  const email = `e2e-p-${runId}-${label}@example.com`;
  const name = `E2E prof ${label}`;
  const { data, error } = await admin!.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { role, display_name: name, age_declared: true, terms_version: "e2e" },
  });
  if (error || !data.user) throw new Error(`createUser ${label}: ${error?.message}`);
  createdIds.push(data.user.id);
  return { id: data.user.id, email, name };
}

async function signIn(page: Page, email: string) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL("**/perfil");
}

test.describe.configure({ mode: "serial" });

test.describe("professional profile", () => {
  test.skip(!configured, "Supabase is not configured");

  test.beforeAll(async () => {
    const probe = await admin!.from("profiles").select("headline").limit(1);
    ready = !probe.error;
  });

  test.afterAll(async () => {
    if (!admin) return;
    for (const id of createdIds) await admin.auth.admin.deleteUser(id);
  });

  test.beforeEach(({ isMobile }) => {
    test.skip(!ready, "The profile_professional migration is not applied to the Supabase project");
    test.skip(isMobile, "Journey runs on desktop only");
  });

  let dev: Account;
  let client: Account;

  test("a developer fills the fields and a visitor sees them on the public profile", async ({ page, browser }) => {
    dev = await makeUser("dev", "developer");
    await signIn(page, dev.email);

    await page.getByLabel("Título profissional").fill("Desenvolvedora front-end");
    await page.getByLabel("Especialidade").fill("Interfaces acessíveis");
    await page.getByLabel("Experiência").selectOption("junior");
    await page.getByLabel("Disponibilidade").selectOption("available");
    await page.getByLabel("Preferência de trabalho").selectOption("remote");
    await page.getByLabel("Localização").fill("Salvador, BA");
    await page.getByLabel("Idiomas").fill("Português, Inglês");
    await page.getByLabel("LinkedIn").fill("linkedin.com/in/e2e-prof");
    await page.getByLabel("Site pessoal").fill("e2e-prof.example.com");
    await page.getByRole("button", { name: "Salvar perfil" }).click();
    await expect(page.getByText("Perfil salvo.")).toBeVisible();

    // Persisted and normalised.
    await page.reload();
    await expect(page.getByLabel("Experiência")).toHaveValue("junior");
    await expect(page.getByLabel("LinkedIn")).toHaveValue("https://www.linkedin.com/in/e2e-prof");
    await expect(page.getByLabel("Site pessoal")).toHaveValue("https://e2e-prof.example.com");

    // A visitor (no session) sees the public profile; the level is labelled as self-declared.
    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto(`/desenvolvedores/${dev.id}`);
    await expect(visitor.getByRole("heading", { name: "Desenvolvedora front-end" })).toBeVisible();
    await expect(visitor.getByText("Experiência (autodeclarada)")).toBeVisible();
    await expect(visitor.getByText("Júnior")).toBeVisible();
    await expect(visitor.getByText("Salvador, BA")).toBeVisible();
    await expect(visitor.getByText("Português, Inglês")).toBeVisible();
    await expect(visitor.getByRole("link", { name: /LinkedIn/ })).toHaveAttribute("href", "https://www.linkedin.com/in/e2e-prof");
    const results = await new AxeBuilder({ page: visitor }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
    await visitor.context().close();
  });

  test("the profile form has no accessibility violations", async ({ page }) => {
    await signIn(page, dev.email);
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
  });

  test("invalid values are refused and nothing is saved", async ({ page }) => {
    await signIn(page, dev.email);
    await page.getByLabel("Título profissional").fill("Outro título");
    await page.getByLabel("LinkedIn").fill("https://evil.example/in/alguem");
    await page.getByLabel("Site pessoal").fill("javascript:alert(1)");
    await page.getByRole("button", { name: "Salvar perfil" }).click();
    await expect(page.getByText("Revise os campos destacados.")).toBeVisible();
    await expect(page.getByText(/Use o endereço do seu perfil, como linkedin/)).toBeVisible();
    await expect(page.getByText(/Use um endereço http ou https válido/)).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Título profissional")).toHaveValue("Desenvolvedora front-end");
  });

  test("a contractor has no professional section", async ({ page }) => {
    client = await makeUser("client", "client");
    await signIn(page, client.email);
    await expect(page.getByLabel("Título profissional")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Editar perfil" })).toBeVisible();
  });
});
