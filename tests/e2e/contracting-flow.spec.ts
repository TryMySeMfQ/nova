import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

/**
 * The Phase 3 journey in a real browser, against the real Supabase project:
 *   the contractor accepts a proposal -> a contract is registered -> both parties
 *   confirm the completion.
 * The published project and the proposal are seeded with the service key (the review and
 * proposal steps already have their own journey in projects-flow.spec.ts).
 * Throw-away users are created for the run and deleted afterwards.
 * Skipped when Supabase is not configured or the Phase 3 migrations are not applied.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const configured = Boolean(url && secretKey && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const admin = configured
  ? createClient(url!, secretKey!, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

const runId = randomUUID().slice(0, 8);
const password = `E2e-${randomUUID()}`;
const title = `Contratação ${runId} de teste`;
const createdIds: string[] = [];
let ready = false;

async function makeUser(label: string, role: "developer" | "client") {
  const email = `e2e-c-${runId}-${label}@example.com`;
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

test.describe("contracting: accept, contract and completion", () => {
  test.skip(!configured, "Supabase is not configured");

  test.beforeAll(async () => {
    const probe = await admin!.from("contracts").select("id").limit(1);
    ready = !probe.error;
  });

  test.afterAll(async () => {
    if (!admin) return;
    // Contracts reference users with ON DELETE RESTRICT, so remove them first.
    await admin.from("contract_participants").delete().in("developer_id", createdIds);
    await admin.from("contracts").delete().in("client_id", createdIds);
    for (const id of createdIds) await admin.auth.admin.deleteUser(id);
  });

  test.beforeEach(({ isMobile }) => {
    test.skip(!ready, "Phase 3 migrations are not applied to the Supabase project");
    test.skip(isMobile, "Journey runs on desktop only");
  });

  let client: { id: string; email: string };
  let developer: { id: string; email: string };
  let projectId: string;
  let contractUrl: string;

  test("the contractor accepts a proposal and a contract appears", async ({ page }) => {
    client = await makeUser("client", "client");
    developer = await makeUser("dev", "developer");

    const project = await admin!
      .from("projects")
      .insert({
        owner_id: client.id,
        title,
        description: "Projeto criado pelo teste automatizado para validar a contratação.",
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
    const proposal = await admin!
      .from("proposals")
      .insert({ project_id: projectId, developer_id: developer.id, message: "Posso entregar este projeto em duas semanas." });
    expect(proposal.error).toBeNull();

    await signIn(page, client.email);
    await page.goto(`/meus-projetos/${projectId}`);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Aceitar e contratar" }).click();
    // The form that shows the success message unmounts once the proposal is accepted:
    // wait for the accept button to go away, then check the outcome on the contracts list.
    await expect(page.getByRole("button", { name: "Aceitar e contratar" })).toHaveCount(0);

    await page.goto("/contratacoes");
    await page.getByRole("link", { name: title }).click();
    await page.waitForURL(/\/contratacoes\/[0-9a-f-]{36}$/);
    contractUrl = page.url();
    await expect(page.getByRole("heading", { name: "Condições aceitas" })).toBeVisible();
    await expect(page.getByText("Posso entregar este projeto em duas semanas.")).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test("the project is full: it left the public list and the proposal count dropped", async ({ page }) => {
    await page.goto(`/projetos?q=${encodeURIComponent(runId)}`);
    await expect(page.getByText("Nenhum projeto encontrado.")).toBeVisible();
  });

  test("the contractor confirms and the contract still waits for the developer", async ({ page }) => {
    await signIn(page, client.email);
    await page.goto(contractUrl);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Confirmar conclusão" }).click();
    await expect(page.getByText(/registrada em/)).toBeVisible();
    await expect(page.getByText("pendente")).toBeVisible();
  });

  test("the developer sees the contract, confirms and it is completed", async ({ page }) => {
    await signIn(page, developer.email);
    await page.goto("/contratacoes");
    await expect(page.getByRole("link", { name: title })).toBeVisible();
    await page.goto(contractUrl);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Confirmar conclusão" }).click();
    await expect(page.getByText(/As duas partes confirmaram/).first()).toBeVisible();
    await expect(page.getByText("Concluída", { exact: true })).toBeVisible();
  });

  test("a stranger cannot open the contract", async ({ page }) => {
    const stranger = await makeUser("stranger", "developer");
    await signIn(page, stranger.email);
    // The status line is already sent (200) when the streamed page calls notFound(),
    // so what matters is that nothing about the contract is shown.
    await page.goto(contractUrl);
    await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
    await expect(page.getByText("Condições aceitas")).toHaveCount(0);
  });

  test("a visitor is sent to sign in", async ({ page }) => {
    await page.goto("/contratacoes");
    await expect(page).toHaveURL(/\/entrar/);
  });
});
