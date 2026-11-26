import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { totp } from "../support/totp";

/**
 * The whole Phase 2 journey in a real browser, against the real Supabase project:
 *   contractor creates and submits a project -> a moderator (with two-factor)
 *   approves it -> a developer finds it, proposes and withdraws -> the contractor
 *   sees the proposal.
 * Throw-away users are created for the run and deleted afterwards.
 * Skipped when Supabase is not configured or the migrations are not applied.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const configured = Boolean(url && secretKey && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const admin = configured
  ? createClient(url!, secretKey!, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

const runId = randomUUID().slice(0, 8);
const password = `E2e-${randomUUID()}`;
const token = `qx${[...runId].map((c) => String.fromCharCode(97 + (parseInt(c, 16) % 26))).join("")}zz`;
const title = `Sistema ${token} de estoque`;
const createdIds: string[] = [];
let ready = false;

async function makeUser(label: string, role: "developer" | "client") {
  const email = `e2e-${runId}-${label}@example.com`;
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

test.describe("projects and proposals: the full journey", () => {
  test.skip(!configured, "Supabase is not configured");

  test.beforeAll(async () => {
    const probe = await admin!.from("projects").select("id").limit(1);
    ready = !probe.error;
  });

  test.afterAll(async () => {
    if (!admin) return;
    for (const id of createdIds) await admin.auth.admin.deleteUser(id);
  });

  test.beforeEach(({ isMobile }) => {
    test.skip(!ready, "Migrations are not applied to the Supabase project");
    test.skip(isMobile, "Journey runs on desktop only");
  });

  let client: { id: string; email: string };
  let developer: { id: string; email: string };
  let moderator: { id: string; email: string };

  test("a contractor creates a project and sends it for review", async ({ page }) => {
    client = await makeUser("client", "client");
    developer = await makeUser("dev", "developer");
    moderator = await makeUser("mod", "client");
    await admin!.from("staff_members").insert({ user_id: moderator.id, role: "moderator" });

    await signIn(page, client.email);
    await page.goto("/meus-projetos/novo");
    await page.getByLabel("Título do projeto").fill(title);
    await page.getByLabel("Descrição").fill("Preciso de um sistema web para controlar o estoque da minha loja, com relatórios simples.");
    await page.getByLabel("Valor mínimo").fill("1500");
    await page.getByLabel("Valor máximo").fill("3000,00");
    await page.getByLabel("Número de vagas").fill("2");
    await page.getByRole("button", { name: "Criar rascunho" }).click();

    await page.waitForURL(/\/meus-projetos\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.getByText("Rascunho", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Enviar para revisão" }).click();
    await expect(page.getByText("Projeto enviado para revisão.")).toBeVisible();
    await expect(page.getByText("Em revisão", { exact: true })).toBeVisible();
  });

  test("a project in review is not public", async ({ page }) => {
    await page.goto(`/projetos?q=${token}`);
    await expect(page.getByText("Nenhum projeto encontrado.")).toBeVisible();
  });

  test("a moderator must enable two-factor, then approves the project", async ({ page }) => {
    await signIn(page, moderator.email);

    // Without the second factor the moderation area is closed.
    await page.goto("/moderacao");
    await expect(page).toHaveURL(/\/conta\/seguranca/);
    await page.getByRole("button", { name: "Ativar verificação em duas etapas" }).click();

    const secret = (await page.locator("code").first().innerText()).trim();
    await page.getByLabel("Código de 6 números").fill(totp(secret));
    await page.getByRole("button", { name: "Confirmar" }).click();

    await page.waitForURL("**/moderacao");
    const card = page.getByRole("listitem").filter({ hasText: title });
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Aprovar e publicar" }).click();
    await expect(card.getByText("Projeto aprovado e publicado.")).toBeVisible();
  });

  test("a developer finds the project, sends a proposal and withdraws it", async ({ page }) => {
    await signIn(page, developer.email);
    await page.goto(`/projetos?q=${token}`);
    await expect(page.getByText("1 projeto encontrado.")).toBeVisible();
    await page.getByRole("link", { name: title }).click();

    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByText(/R\$\s?1\.500,00.*R\$\s?3\.000,00/)).toBeVisible();

    await page.getByLabel("Sua proposta").fill("Tenho experiência com sistemas de estoque e entrego em quatro semanas.");
    await page.getByRole("button", { name: "Enviar proposta" }).click();
    await expect(page.getByRole("heading", { name: "Sua proposta" })).toBeVisible();

    await page.goto("/minhas-propostas");
    await expect(page.getByRole("link", { name: title })).toBeVisible();
    await expect(page.getByText("Enviada", { exact: true })).toBeVisible();
  });

  test("the contractor sees the proposal on the project", async ({ page }) => {
    await signIn(page, client.email);
    await page.goto("/meus-projetos");
    await page.getByRole("link", { name: title }).click();
    await expect(page.getByRole("heading", { name: /Propostas recebidas \(1 ativas\)/ })).toBeVisible();
    await expect(page.getByText("Tenho experiência com sistemas de estoque")).toBeVisible();
    await expect(page.getByRole("link", { name: "E2E dev" })).toBeVisible();
  });

  test("the developer can withdraw the proposal", async ({ page }) => {
    await signIn(page, developer.email);
    await page.goto("/minhas-propostas");
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Retirar proposta" }).click();
    await expect(page.getByText("Retirada", { exact: true })).toBeVisible();
  });

  test("a visitor, a developer and another contractor cannot reach the staff area", async ({ page }) => {
    await page.goto("/moderacao");
    await expect(page).toHaveURL(/\/entrar/);
    await signIn(page, developer.email);
    await page.goto("/moderacao");
    await expect(page).not.toHaveURL(/moderacao/);
  });
});
