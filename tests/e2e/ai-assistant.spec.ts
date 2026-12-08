import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

/**
 * The AI assistant journey in a real browser, desktop and mobile:
 *   contractor chats -> reviews the draft -> confirms -> the draft is saved (NOT published).
 *
 * The model turn (POST /api/ai/project-assistant) is answered by the browser-level mock below,
 * so there is no LLM call, no cost and no test-only code in production. The confirmation and
 * save endpoints are the real ones, against the real Supabase project.
 * Skipped when Supabase or AI_CONFIRMATION_SECRET are not configured, or migrations are missing.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const configured = Boolean(
  url && secretKey && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY && process.env.AI_CONFIRMATION_SECRET,
);
const admin = configured
  ? createClient(url!, secretKey!, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

const runId = randomUUID().slice(0, 8);
const password = `E2e-${randomUUID()}`;
const title = `Aplicativo de delivery ${runId}`;
const createdIds: string[] = [];
let ready = false;

const modelResult = {
  status: "draft_ready",
  message: "Montei um rascunho. Revise os campos antes de salvar.",
  questions: [],
  title,
  description: "Aplicativo para pequenos restaurantes receberem pedidos online e acompanharem entregas.",
  objective: null,
  category: "Mobile",
  skills: [{ id: null, name: "React Native", source: "suggestion" }],
  functional_requirements: ["Cardápio digital", "Acompanhamento do pedido"],
  non_functional_requirements: [],
  deliverables: ["Aplicativo publicado nas lojas"],
  suggested_deadline: "3 meses",
  suggested_budget: { min_cents: 500000, max_cents: 1000000, note: null },
  hiring_modality: "individual",
  conditions: [],
  missing_information: [],
  recommendations: [],
  assumptions: [],
};

test.describe("AI assistant: from idea to a saved draft", () => {
  test.skip(!configured, "Supabase or AI_CONFIRMATION_SECRET is not configured");

  let email: string;
  let userId: string;

  test.beforeAll(async () => {
    const probe = await admin!.from("skills").select("id").limit(1);
    ready = !probe.error;
    if (!ready) return;
    email = `e2e-${runId}-ai@example.com`;
    const { data, error } = await admin!.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { role: "client", display_name: "E2E AI", age_declared: true, terms_version: "e2e" },
    });
    if (error || !data.user) throw new Error(`createUser: ${error?.message}`);
    userId = data.user.id;
    createdIds.push(userId);
  });

  test.afterAll(async () => {
    if (!admin) return;
    for (const id of createdIds) await admin.auth.admin.deleteUser(id);
  });

  test.beforeEach(() => {
    test.skip(!ready, "Migrations are not applied to the Supabase project");
  });

  test("a visitor is sent to sign in", async ({ page }) => {
    await page.goto("/meus-projetos/assistente");
    await expect(page).toHaveURL(/\/entrar/);
  });

  test("chat, review, confirm and save as a draft that is not published", async ({ page }) => {
    await page.route("**/api/ai/project-assistant", async (route) => {
      await route.fulfill({ json: { result: modelResult } });
    });

    await page.goto("/entrar");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha").fill(password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.waitForURL("**/perfil");

    await page.goto("/meus-projetos/assistente");
    await page.getByRole("textbox").first().fill("Quero um aplicativo de delivery para pequenos restaurantes.");
    await page.getByRole("button", { name: "Começar" }).click();

    await expect(page.getByLabel("Título do projeto")).toHaveValue(title);
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toEqual([]);

    await page.getByRole("button", { name: "Revisar e salvar rascunho" }).click();
    const confirmation = page.getByRole("region", { name: "Confirmação" });
    await expect(confirmation).toBeVisible();
    await expect(confirmation.getByText(/não será publicado/i)).toBeVisible();

    await confirmation.getByRole("button", { name: "Confirmo: salvar como rascunho" }).click();
    await expect(page.getByText("Ele ainda não foi publicado.")).toBeVisible();

    const { data, error } = await admin!.from("projects").select("status").eq("owner_id", userId).eq("title", title);
    expect(error).toBeNull();
    expect(data).toEqual([{ status: "draft" }]);
  });

  test("saving without a server-issued token is refused", async ({ page }) => {
    await page.goto("/entrar");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha").fill(password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.waitForURL("**/perfil");

    const status = await page.evaluate(async (draftTitle) => {
      const response = await fetch("/api/ai/project-assistant/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draft: {
            title: draftTitle,
            description: "Descrição suficientemente longa para validar o rascunho.",
            objective: null,
            category: null,
            skills: [],
            functional_requirements: [],
            non_functional_requirements: [],
            deliverables: [],
            suggested_deadline: null,
            budget_min_cents: 100000,
            budget_max_cents: 200000,
            slots: 1,
            hiring_modality: "individual",
            conditions: [],
          },
          token: "forged-token-that-is-long-enough.signature",
        }),
      });
      return response.status;
    }, `${title} forjado`);

    // 409 = reached the confirmation check and was refused (a 400 would mean a malformed draft).
    expect(status).toBe(409);
    const { data } = await admin!.from("projects").select("id").eq("owner_id", userId).eq("title", `${title} forjado`);
    expect(data).toEqual([]);
  });
});
