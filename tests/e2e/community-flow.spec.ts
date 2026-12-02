import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

/**
 * Phases 4 to 6 in a real browser, against the real Supabase project:
 *   a developer creates a team and invites someone -> the invitee accepts ->
 *   comments on a project -> the contractor and the developer chat -> a message is reported.
 * The published project and the proposal are seeded with the service key.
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
const title = `Comunidade ${runId} de teste`;
const createdIds: string[] = [];
let ready = false;

async function makeUser(label: string, role: "developer" | "client") {
  const email = `e2e-m-${runId}-${label}@example.com`;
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

test.describe("teams, comments, chat and reports", () => {
  test.skip(!configured, "Supabase is not configured");

  test.beforeAll(async () => {
    const probe = await admin!.from("conversations").select("id").limit(1);
    ready = !probe.error;
  });

  test.afterAll(async () => {
    if (!admin) return;
    await admin.from("contract_participants").delete().in("developer_id", createdIds);
    await admin.from("contracts").delete().in("client_id", createdIds);
    await admin.from("proposals").delete().in("developer_id", createdIds);
    await admin.from("teams").delete().in("leader_id", createdIds);
    for (const id of createdIds) await admin.auth.admin.deleteUser(id);
  });

  test.beforeEach(({ isMobile }) => {
    test.skip(!ready, "Phase 4-6 migrations are not applied to the Supabase project");
    test.skip(isMobile, "Journey runs on desktop only");
  });

  let client: { id: string; email: string };
  let leader: { id: string; email: string };
  let mate: { id: string; email: string };
  let projectId: string;
  let conversationUrl: string;

  test("a developer creates a team, invites a mate, who accepts", async ({ page, browser }) => {
    client = await makeUser("client", "client");
    leader = await makeUser("leader", "developer");
    mate = await makeUser("mate", "developer");

    await signIn(page, leader.email);
    await page.goto("/equipes");
    await page.getByLabel("Nome da equipe").fill(`Equipe ${runId}`);
    await page.getByRole("button", { name: "Criar equipe" }).click();
    await page.waitForURL(/\/equipes\/[0-9a-f-]{36}$/);

    await page.getByLabel("E-mail da pessoa convidada").fill(mate.email);
    await page.getByRole("button", { name: "Convidar" }).click();
    await expect(page.getByText(/Se existir uma conta de desenvolvedor/)).toBeVisible();

    const other = await browser.newPage();
    await signIn(other, mate.email);
    await other.goto("/equipes");
    await other.getByRole("button", { name: "Aceitar" }).click();
    await expect(other.getByRole("link", { name: `Equipe ${runId}` })).toBeVisible();
    await other.close();
  });

  test("a developer comments on a published project", async ({ page }) => {
    const project = await admin!
      .from("projects")
      .insert({
        owner_id: client.id,
        title,
        description: "Projeto criado pelo teste automatizado para comentários e conversa.",
        remuneration_min_cents: 100000,
        remuneration_max_cents: 200000,
        slots: 1,
        status: "published",
        published_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    expect(project.error).toBeNull();
    projectId = project.data!.id;
    expect((await admin!.from("proposals").insert({ project_id: projectId, developer_id: mate.id, message: "Posso entregar este projeto em duas semanas." })).error).toBeNull();

    await signIn(page, mate.email);
    await page.goto(`/projetos/${projectId}`);
    await page.getByLabel("Escreva um comentário").fill("Tenho interesse neste projeto.");
    await page.getByRole("button", { name: "Comentar" }).click();
    await expect(page.getByText("Comentário publicado.")).toBeVisible();
    await expect(page.getByText("Tenho interesse neste projeto.")).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test("the contractor opens a conversation and writes", async ({ page }) => {
    await signIn(page, client.email);
    await page.goto(`/meus-projetos/${projectId}`);
    await page.getByRole("button", { name: "Conversar" }).click();
    await page.waitForURL(/\/conversas\/[0-9a-f-]{36}$/);
    conversationUrl = page.url();
    await page.getByLabel("Sua mensagem").fill("Olá! Pode me contar mais sobre a sua experiência?");
    await page.getByRole("button", { name: "Enviar", exact: true }).click();
    await expect(page.getByText("Mensagem enviada.")).toBeVisible();
  });

  test("the developer replies and can report the other message", async ({ page }) => {
    await signIn(page, mate.email);
    await page.goto(conversationUrl);
    await expect(page.getByText("Olá! Pode me contar mais")).toBeVisible();
    await page.getByLabel("Sua mensagem").fill("Claro! Trabalho com isso há dois anos.");
    await page.getByRole("button", { name: "Enviar", exact: true }).click();
    await expect(page.getByText("Mensagem enviada.")).toBeVisible();

    await page.getByText("Denunciar mensagem").click();
    await page.getByLabel("Motivo").selectOption("spam");
    await page.getByRole("button", { name: "Enviar denúncia" }).click();
    await expect(page.getByText(/Denúncia enviada/)).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test("a stranger cannot open the conversation, and visitors are sent to sign in", async ({ page }) => {
    const stranger = await makeUser("stranger", "developer");
    await signIn(page, stranger.email);
    // The status line is already sent (200) when the streamed page calls notFound(),
    // so what matters is that nothing from the conversation is shown.
    await page.goto(conversationUrl);
    await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
    await expect(page.getByText("Olá! Pode me contar mais")).toHaveCount(0);

    await page.context().clearCookies();
    await page.goto("/conversas");
    await expect(page).toHaveURL(/\/entrar/);
    await page.goto("/moderacao/denuncias");
    await expect(page).toHaveURL(/\/entrar/);
  });
});
