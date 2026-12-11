import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

/**
 * Marketplace (spec 3.6/3.7, D-87) against the real Supabase project: a company filters public developers and
 * public teams, bookmarks them, sees them on /favoritos and removes them. Private profiles never show.
 * Throw-away users, deleted afterwards. Skipped when Supabase is not configured or migration
 * 20261214100000_marketplace_search.sql is missing.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const configured = Boolean(url && secretKey && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const admin = configured ? createClient(url!, secretKey!, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

const WCAG = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const runId = randomUUID().slice(0, 8);
const password = `E2e-${randomUUID()}`;
const place = `Cidade${runId}`;
const createdIds: string[] = [];
let ready = false;

type Account = { id: string; email: string; name: string };

async function makeUser(label: string, role: "developer" | "client"): Promise<Account> {
  const email = `e2e-m-${runId}-${label}@example.com`;
  const name = `E2E mkt ${label} ${runId}`;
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

test.describe("marketplace", () => {
  test.skip(!configured, "Supabase is not configured");

  let company: Account;
  let devPublic: Account;
  let devPrivate: Account;
  let teamName: string;

  test.beforeAll(async () => {
    const probe = await admin!.from("favorites").select("kind").limit(1);
    ready = !probe.error;
    if (!ready) return;
    company = await makeUser("empresa", "client");
    devPublic = await makeUser("dev", "developer");
    devPrivate = await makeUser("privado", "developer");
    const profile = { availability: "available", experience_level: "senior", work_mode: "remote", location: place };
    expect((await admin!.from("profiles").update({ ...profile, is_public: true, headline: "Especialista em testes" }).eq("id", devPublic.id)).error).toBeNull();
    expect((await admin!.from("profiles").update({ ...profile, is_public: false }).eq("id", devPrivate.id)).error).toBeNull();

    teamName = `Equipe mkt ${runId}`;
    const team = await admin!.from("teams").insert({ name: teamName, leader_id: devPublic.id, description: "Equipe de teste do marketplace, focada em qualidade.", availability: "available", work_mode: "remote", location: place, is_public: true }).select("id").single();
    expect(team.error).toBeNull();
    await admin!.from("team_members").upsert({ team_id: team.data!.id, developer_id: devPublic.id });
    const hidden = await admin!.from("teams").insert({ name: `Privada ${runId}`, leader_id: devPrivate.id, location: place }).select("id").single();
    expect(hidden.error).toBeNull();
  });

  test.afterAll(async () => {
    if (!admin) return;
    await admin.from("teams").delete().in("leader_id", createdIds);
    for (const id of createdIds) await admin.auth.admin.deleteUser(id);
  });

  test.beforeEach(({ isMobile }) => {
    test.skip(!ready, "The marketplace_search migration is not applied to the Supabase project");
    test.skip(isMobile, "Journey runs on desktop only");
  });

  test("a visitor is sent to sign in", async ({ page }) => {
    await page.goto("/equipes/explorar");
    await expect(page).toHaveURL(/\/entrar/);
    await page.goto("/favoritos");
    await expect(page).toHaveURL(/\/entrar/);
  });

  test("a company filters developers by place and never sees a private profile", async ({ page }) => {
    await signIn(page, company.email);
    await page.goto(`/desenvolvedores?local=${place}`);
    await expect(page.getByRole("link", { name: devPublic.name })).toBeVisible();
    await expect(page.getByText(devPrivate.name)).toHaveCount(0);
    await expect(page.getByText("Especialista em testes")).toBeVisible();
    await expect(page.getByRole("list", { name: "Perfil" }).getByRole("listitem")).toHaveText(["Disponível", "Sênior", "Remoto", place]);

    await page.goto(`/desenvolvedores?local=${place}&nivel=junior`);
    await expect(page.getByText("Ninguém corresponde a esses filtros")).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
  });

  test("the filter form sends the chosen values in the URL", async ({ page }) => {
    await signIn(page, company.email);
    await page.goto("/desenvolvedores");
    await page.getByLabel("Disponibilidade").selectOption("available");
    await page.getByLabel("Localização").fill(place);
    await page.getByRole("button", { name: "Filtrar" }).click();
    await expect(page).toHaveURL(new RegExp(`disponibilidade=available.*local=${place}`));
    await expect(page.getByRole("link", { name: devPublic.name })).toBeVisible();
  });

  test("a company explores public teams only, with no accessibility violations", async ({ page }) => {
    await signIn(page, company.email);
    await page.goto(`/equipes/explorar?local=${place}`);
    await expect(page.getByRole("link", { name: teamName })).toBeVisible();
    await expect(page.getByText(`Privada ${runId}`)).toHaveCount(0);
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
  });

  test("a company bookmarks a developer and a team, sees them, and removes them", async ({ page }) => {
    await signIn(page, company.email);
    await page.goto("/favoritos");
    await expect(page.getByText("Nenhum favorito ainda")).toBeVisible();

    await page.goto(`/desenvolvedores?local=${place}`);
    await page.getByRole("button", { name: `Favoritar: ${devPublic.name}` }).click();
    await expect(page.getByText("Adicionado aos favoritos.")).toBeVisible();
    await page.goto(`/equipes/explorar?local=${place}`);
    await page.getByRole("button", { name: `Favoritar: ${teamName}` }).click();
    await expect(page.getByText("Adicionado aos favoritos.")).toBeVisible();

    await page.goto("/favoritos");
    await expect(page.getByRole("link", { name: devPublic.name })).toBeVisible();
    await expect(page.getByRole("link", { name: teamName })).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);

    await page.getByRole("button", { name: `Remover dos favoritos: ${teamName}` }).click();
    await expect(page.getByRole("link", { name: teamName })).toHaveCount(0);
    await page.getByRole("button", { name: `Remover dos favoritos: ${devPublic.name}` }).click();
    await expect(page.getByText("Nenhum favorito ainda")).toBeVisible();
  });

  test("a developer sees the listings but cannot bookmark, and has no favorites page", async ({ page }) => {
    await signIn(page, devPublic.email);
    await page.goto(`/equipes/explorar?local=${place}`);
    await expect(page.getByRole("link", { name: teamName })).toBeVisible();
    await expect(page.getByRole("button", { name: /Favoritar/ })).toHaveCount(0);
    await page.goto("/favoritos");
    await expect(page).not.toHaveURL(/\/favoritos$/);
  });
});
