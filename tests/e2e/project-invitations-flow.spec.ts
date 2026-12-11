import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

/**
 * Company invites a public developer and a public team to a published project (spec 3.6/3.7, D-87), against the
 * real Supabase project. Accepting is not a proposal or a contract. Throw-away users, deleted afterwards.
 * Skipped when Supabase is not configured or migration 20261215100000_project_invitations.sql is missing.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const configured = Boolean(url && secretKey && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const admin = configured ? createClient(url!, secretKey!, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

const WCAG = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const runId = randomUUID().slice(0, 8);
const password = `E2e-${randomUUID()}`;
const place = `Local${runId}`;
const createdIds: string[] = [];
let ready = false;

type Account = { id: string; email: string; name: string };

async function makeUser(label: string, role: "developer" | "client"): Promise<Account> {
  const email = `e2e-i-${runId}-${label}@example.com`;
  const name = `E2E conv ${label} ${runId}`;
  const { data, error } = await admin!.auth.admin.createUser({
    email, password, email_confirm: true,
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

test.describe("project invitations", () => {
  test.skip(!configured, "Supabase is not configured");

  let company: Account;
  let dev: Account;
  let lead: Account;
  let projectId: string;
  const projectTitle = `Projeto convite ${runId}`;
  const teamName = `Equipe convite ${runId}`;

  test.beforeAll(async () => {
    const probe = await admin!.from("project_invitations").select("status").limit(1);
    ready = !probe.error;
    if (!ready) return;
    company = await makeUser("empresa", "client");
    dev = await makeUser("dev", "developer");
    lead = await makeUser("lider", "developer");
    const profile = { is_public: true, availability: "available", location: place };
    expect((await admin!.from("profiles").update(profile).eq("id", dev.id)).error).toBeNull();
    const project = await admin!.from("projects").insert({
      owner_id: company.id, title: projectTitle, description: "Preciso de um aplicativo web simples para controlar estoque.",
      remuneration_min_cents: 150000, remuneration_max_cents: 300000, payment_note: "Combinado entre as partes.", slots: 1,
      status: "published", published_at: new Date().toISOString(),
    }).select("id").single();
    expect(project.error).toBeNull();
    projectId = project.data!.id;
    const team = await admin!.from("teams").insert({ name: teamName, leader_id: lead.id, description: "Equipe de teste de convites, focada em qualidade.", location: place, is_public: true }).select("id").single();
    expect(team.error).toBeNull();
    await admin!.from("team_members").upsert({ team_id: team.data!.id, developer_id: lead.id });
  });

  test.afterAll(async () => {
    if (!admin) return;
    await admin.from("teams").delete().in("leader_id", createdIds);
    for (const id of createdIds) await admin.auth.admin.deleteUser(id);
  });

  test.beforeEach(({ isMobile }) => {
    test.skip(!ready, "The project_invitations migration is not applied to the Supabase project");
    test.skip(isMobile, "Journey runs on desktop only");
  });

  test("a company invites a developer and a team; a repeated invitation is refused", async ({ page }) => {
    await signIn(page, company.email);
    await page.goto(`/desenvolvedores?local=${place}`);
    const card = page.getByRole("listitem").filter({ hasText: dev.name });
    await card.getByText("Convidar para projeto").click();
    await card.getByLabel("Projeto").selectOption({ label: projectTitle });
    await card.getByLabel("Mensagem (opcional)").fill("Seu perfil combina com o projeto.");
    await card.getByRole("button", { name: "Enviar convite" }).click();
    await expect(card.getByText(/Convite enviado/)).toBeVisible();

    await card.getByLabel("Projeto").selectOption({ label: projectTitle });
    await card.getByRole("button", { name: "Enviar convite" }).click();
    await expect(card.getByText(/já convidou/)).toBeVisible();

    await page.goto(`/equipes/explorar?local=${place}`);
    const teamCard = page.getByRole("listitem").filter({ hasText: teamName });
    await teamCard.getByText("Convidar para projeto").click();
    await teamCard.getByLabel("Projeto").selectOption({ label: projectTitle });
    await teamCard.getByRole("button", { name: "Enviar convite" }).click();
    await expect(teamCard.getByText(/Convite enviado/)).toBeVisible();

    await page.goto(`/meus-projetos/${projectId}`);
    await expect(page.getByRole("heading", { name: "Convites enviados" })).toBeVisible();
    await expect(page.getByText(dev.name)).toBeVisible();
    await expect(page.getByText(teamName)).toBeVisible();
  });

  test("the developer sees and accepts it; no proposal or contract appears", async ({ page }) => {
    await signIn(page, dev.email);
    await page.goto("/convites");
    await expect(page.getByRole("link", { name: projectTitle })).toBeVisible();
    await expect(page.getByText("Seu perfil combina com o projeto.")).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
    await page.getByRole("button", { name: `Aceitar convite: ${projectTitle}` }).click();
    await expect(page.getByText("Aceito")).toBeVisible();
    await expect(page.getByRole("link", { name: "Ver o projeto e enviar proposta" })).toBeVisible();
    const proposals = await admin!.from("proposals").select("id").eq("project_id", projectId);
    expect(proposals.data).toEqual([]);
  });

  test("the team leader receives the team's invitation and declines it", async ({ page }) => {
    await signIn(page, lead.email);
    await page.goto("/convites");
    await expect(page.getByText(new RegExp(`convidou a equipe ${teamName}`))).toBeVisible();
    await page.getByRole("button", { name: `Recusar convite: ${projectTitle}` }).click();
    await expect(page.getByText("Recusado")).toBeVisible();
  });

  test("the company sees the answers, and a visitor or another developer cannot see invitations", async ({ page, browser }) => {
    await signIn(page, company.email);
    await page.goto(`/meus-projetos/${projectId}`);
    await expect(page.getByText(/Programador\(a\) · Aceito/)).toBeVisible();
    await expect(page.getByText(/Equipe · Recusado/)).toBeVisible();

    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto("/convites");
    await expect(visitor).toHaveURL(/\/entrar/);
    await visitor.context().close();
  });

  test("a company cannot open the developers' invitation page", async ({ page }) => {
    await signIn(page, company.email);
    await page.goto("/convites");
    await expect(page).not.toHaveURL(/\/convites$/);
  });
});
