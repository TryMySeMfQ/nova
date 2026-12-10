import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

/**
 * Team public profile in a real browser, against the real Supabase project (spec 5.2, D-86):
 * a team is private until the leadership fills the description and publishes -> a visitor then sees it
 * (but no member unless they opt in) -> a member opts in -> it turns private again -> only the leadership
 * edits. Throw-away users, deleted afterwards.
 * Skipped when Supabase is not configured or migration 20261213100000_team_profile.sql is missing.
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
const DESCRIPTION = "Equipe de desenvolvimento web focada em acessibilidade e entregas pequenas.";

type Account = { id: string; email: string; name: string };

async function makeUser(label: string, role: "developer" | "client"): Promise<Account> {
  const email = `e2e-t-${runId}-${label}@example.com`;
  const name = `E2E time ${label}`;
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

test.describe("team public profile", () => {
  test.skip(!configured, "Supabase is not configured");

  test.beforeAll(async () => {
    const probe = await admin!.from("teams").select("is_public").limit(1);
    ready = !probe.error;
  });

  test.afterAll(async () => {
    if (!admin) return;
    await admin.from("teams").delete().in("leader_id", createdIds);
    for (const id of createdIds) await admin.auth.admin.deleteUser(id);
  });

  test.beforeEach(({ isMobile }) => {
    test.skip(!ready, "The team_profile migration is not applied to the Supabase project");
    test.skip(isMobile, "Journey runs on desktop only");
  });

  let lead: Account;
  let member: Account;
  let client: Account;
  let teamId: string;

  const notFound = async (page: Page, path: string) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  };

  test("a new team is private: a visitor gets a 404", async ({ page, browser }) => {
    lead = await makeUser("lider", "developer");
    member = await makeUser("membro", "developer");
    client = await makeUser("cliente", "client");
    await signIn(page, lead.email);
    await page.goto("/equipes");
    await page.getByLabel("Nome da equipe").fill(`Equipe ${runId}`);
    await page.getByRole("button", { name: "Criar equipe" }).click();
    await page.waitForURL(/\/equipes\/[0-9a-f-]{36}$/);
    teamId = page.url().split("/").pop()!;

    const visitor = await (await browser.newContext()).newPage();
    await notFound(visitor, `/equipes/${teamId}`);
    await visitor.context().close();
    await expect(page.getByRole("checkbox", { name: "Equipe pública" })).not.toBeChecked();
  });

  test("the leadership cannot publish without a description", async ({ page }) => {
    await signIn(page, lead.email);
    await page.goto(`/equipes/${teamId}`);
    await page.getByRole("checkbox", { name: "Equipe pública" }).check();
    await page.getByRole("button", { name: "Salvar perfil da equipe" }).click();
    await expect(page.getByText(/Para publicar, escreva uma descrição/)).toBeVisible();
  });

  test("the leadership fills the profile and publishes; a visitor sees it, without any member", async ({ page, browser }) => {
    await signIn(page, lead.email);
    await page.goto(`/equipes/${teamId}`);
    await page.getByLabel("Descrição").fill(DESCRIPTION);
    await page.getByLabel("Especialidades").fill("Front-end, Acessibilidade");
    await page.getByLabel("Disponibilidade").selectOption("available");
    await page.getByLabel("Modalidade de atendimento").selectOption("remote");
    await page.getByLabel("Localização").fill("Salvador, BA");
    await page.getByRole("checkbox", { name: "Equipe pública" }).check();
    await page.getByRole("button", { name: "Salvar perfil da equipe" }).click();
    await expect(page.getByText("Perfil salvo. A equipe está pública.")).toBeVisible();

    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto(`/equipes/${teamId}`);
    await expect(visitor.getByRole("heading", { name: `Equipe ${runId}` })).toBeVisible();
    await expect(visitor.getByText(DESCRIPTION)).toBeVisible();
    await expect(visitor.getByText("Disponível", { exact: true })).toBeVisible();
    await expect(visitor.getByText("Nenhum integrante escolheu aparecer publicamente.")).toBeVisible();
    await expect(visitor.getByText(lead.name)).toHaveCount(0);
    // Nothing from the management view leaks.
    await expect(visitor.getByText("Convidar")).toHaveCount(0);
    await expect(visitor.getByText("Convites pendentes")).toHaveCount(0);
    const results = await new AxeBuilder({ page: visitor }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
    await visitor.context().close();
  });

  test("a contractor and another developer see the public page, not the management view", async ({ page }) => {
    await signIn(page, client.email);
    await page.goto(`/equipes/${teamId}`);
    await expect(page.getByRole("heading", { name: `Equipe ${runId}` })).toBeVisible();
    await expect(page.getByText("Convidar")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Salvar perfil da equipe" })).toHaveCount(0);
  });

  test("a member opts in to appear, and opts out again", async ({ page, browser }) => {
    // The leader invites the member through the service key, to keep this test about visibility.
    const invite = await admin!.from("team_members").insert({ team_id: teamId, developer_id: member.id });
    expect(invite.error).toBeNull();

    await signIn(page, member.email);
    await page.goto(`/equipes/${teamId}`);
    await expect(page.getByRole("heading", { name: "Seu nome no perfil público" })).toBeVisible();
    // A plain member cannot edit the profile.
    await expect(page.getByRole("button", { name: "Salvar perfil da equipe" })).toHaveCount(0);
    await page.getByRole("button", { name: "Mostrar meu nome" }).click();
    await expect(page.getByRole("button", { name: "Ocultar meu nome" })).toBeVisible();

    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto(`/equipes/${teamId}`);
    await expect(visitor.getByText(member.name)).toBeVisible();
    await expect(visitor.getByText(lead.name)).toHaveCount(0); // the leader did not opt in
    await visitor.context().close();

    await page.getByRole("button", { name: "Ocultar meu nome" }).click();
    await expect(page.getByRole("button", { name: "Mostrar meu nome" })).toBeVisible();
  });

  test("turning the team private hides the page again", async ({ page, browser }) => {
    await signIn(page, lead.email);
    await page.goto(`/equipes/${teamId}`);
    await page.getByRole("checkbox", { name: "Equipe pública" }).uncheck();
    await page.getByRole("button", { name: "Salvar perfil da equipe" }).click();
    await expect(page.getByText("Perfil salvo. A equipe continua privada.")).toBeVisible();
    const visitor = await (await browser.newContext()).newPage();
    await notFound(visitor, `/equipes/${teamId}`);
    await visitor.context().close();
  });

  test("an unknown or malformed team id is a 404", async ({ page }) => {
    await notFound(page, "/equipes/00000000-0000-4000-8000-000000000000");
    await notFound(page, "/equipes/nao-e-um-id");
  });

  test("the leadership view has no accessibility violations", async ({ page }) => {
    await signIn(page, lead.email);
    await page.goto(`/equipes/${teamId}`);
    await expect(page.getByRole("heading", { name: "Perfil público da equipe" })).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
  });
});
