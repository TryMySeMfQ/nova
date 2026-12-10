import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

/**
 * Company profile in a real browser, against the real Supabase project (spec 3.2, D-85):
 * a company stays private by default -> fills the fields and publishes the profile -> a visitor sees the
 * facts but NOT the contact -> the company publishes the contact -> the visitor sees it -> the page only
 * exists for public companies. Throw-away users, deleted afterwards.
 * Skipped when Supabase is not configured or migration 20261212100000_company_profile.sql is missing.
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
  const email = `e2e-c-${runId}-${label}@example.com`;
  const name = `E2E empresa ${label}`;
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

test.describe("company profile", () => {
  test.skip(!configured, "Supabase is not configured");

  test.beforeAll(async () => {
    const probe = await admin!.from("profiles").select("sector").limit(1);
    const table = await admin!.from("company_contacts").select("profile_id").limit(1);
    ready = !probe.error && !table.error;
  });

  test.afterAll(async () => {
    if (!admin) return;
    for (const id of createdIds) await admin.auth.admin.deleteUser(id);
  });

  test.beforeEach(({ isMobile }) => {
    test.skip(!ready, "The company_profile migration is not applied to the Supabase project");
    test.skip(isMobile, "Journey runs on desktop only");
  });

  let company: Account;
  let dev: Account;

  test("a company is private by default: visitors get a 404", async ({ page, browser }) => {
    company = await makeUser("empresa", "client");
    dev = await makeUser("dev", "developer");
    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto(`/empresas/${company.id}`);
    await expect(visitor.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
    await visitor.context().close();

    await signIn(page, company.email);
    await expect(page.getByLabel("Setor de atuação")).toBeVisible();
    await expect(page.getByRole("checkbox", { name: "Perfil público", exact: true })).not.toBeChecked();
    await expect(page.getByRole("checkbox", { name: "Mostrar o contato no perfil público" })).not.toBeChecked();
  });

  test("the company fills the fields and publishes the profile; the contact stays private", async ({ page, browser }) => {
    await signIn(page, company.email);
    await page.getByLabel("Bio").fill("Somos uma empresa de logística que precisa de sistemas sob medida.");
    await page.getByLabel("Setor de atuação").fill("Logística");
    await page.getByLabel("Ano de fundação").fill("2012");
    await page.getByLabel("Tamanho da empresa").selectOption("11-50");
    await page.getByLabel("Localização").fill("Salvador, BA");
    await page.getByLabel("Site oficial").fill("empresa-e2e.example.com");
    await page.getByLabel("LinkedIn da empresa").fill("linkedin.com/company/empresa-e2e");
    await page.getByLabel("E-mail comercial").fill("Contato@Empresa-E2E.example.com");
    await page.getByLabel("Telefone comercial").fill("+55 71 3000-0000");
    await page.getByRole("checkbox", { name: "Perfil público", exact: true }).check();
    await page.getByRole("button", { name: "Salvar perfil" }).click();
    await expect(page.getByText("Perfil salvo.")).toBeVisible();

    await page.reload();
    await expect(page.getByLabel("Site oficial")).toHaveValue("https://empresa-e2e.example.com");
    await expect(page.getByLabel("LinkedIn da empresa")).toHaveValue("https://www.linkedin.com/company/empresa-e2e");
    await expect(page.getByLabel("E-mail comercial")).toHaveValue("contato@empresa-e2e.example.com");

    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto(`/empresas/${company.id}`);
    await expect(visitor.getByRole("heading", { level: 1, name: company.name })).toBeVisible();
    await expect(visitor.getByText("Logística", { exact: true })).toBeVisible();
    await expect(visitor.getByText("11 a 50 pessoas")).toBeVisible();
    await expect(visitor.getByText("Somos uma empresa de logística")).toBeVisible();
    await expect(visitor.getByRole("link", { name: /LinkedIn da empresa/ })).toHaveAttribute("href", "https://www.linkedin.com/company/empresa-e2e");
    // The business contact was not published.
    await expect(visitor.getByRole("heading", { name: "Contato comercial" })).toHaveCount(0);
    await expect(visitor.getByText("contato@empresa-e2e.example.com")).toHaveCount(0);
    const results = await new AxeBuilder({ page: visitor }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
    await visitor.context().close();
  });

  test("when the company publishes the contact, visitors see it", async ({ page, browser }) => {
    await signIn(page, company.email);
    await page.getByRole("checkbox", { name: "Mostrar o contato no perfil público" }).check();
    await page.getByRole("button", { name: "Salvar perfil" }).click();
    await expect(page.getByText("Perfil salvo.")).toBeVisible();

    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto(`/empresas/${company.id}`);
    await expect(visitor.getByRole("heading", { name: "Contato comercial" })).toBeVisible();
    await expect(visitor.getByRole("link", { name: "contato@empresa-e2e.example.com" })).toBeVisible();
    await visitor.context().close();
  });

  test("invalid values are refused: a person's LinkedIn is not a company page", async ({ page }) => {
    await signIn(page, company.email);
    await page.getByLabel("LinkedIn da empresa").fill("linkedin.com/in/uma-pessoa");
    await page.getByLabel("Ano de fundação").fill("3000");
    await page.getByRole("button", { name: "Salvar perfil" }).click();
    await expect(page.getByText("Revise os campos destacados.")).toBeVisible();
    await expect(page.getByText(/Use o endereço da página da empresa/)).toBeVisible();
    await expect(page.getByText(/O ano deve estar entre 1800/)).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Ano de fundação")).toHaveValue("2012");
  });

  test("turning the profile private hides the page and the contact again", async ({ page, browser }) => {
    await signIn(page, company.email);
    await page.getByRole("checkbox", { name: "Perfil público", exact: true }).uncheck();
    await page.getByRole("button", { name: "Salvar perfil" }).click();
    await expect(page.getByText("Perfil salvo.")).toBeVisible();
    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto(`/empresas/${company.id}`);
    await expect(visitor.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
    await visitor.context().close();
  });

  test("a developer id is not a company page, and a company id is not a developer page", async ({ page }) => {
    await page.goto(`/empresas/${dev.id}`);
    await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
    await page.goto(`/desenvolvedores/${company.id}`);
    await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
    await page.goto("/empresas/nao-e-um-id");
    await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  });

  test("the company form has no accessibility violations", async ({ page }) => {
    await signIn(page, company.email);
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
  });
});
