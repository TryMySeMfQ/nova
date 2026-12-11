import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

/**
 * Skill tags in a real browser, against the real Supabase project (D-73 to D-82):
 *   a developer picks tags in the profile -> a visitor sees them on the public profile ->
 *   the directory (signed-in only) filters by ALL the chosen tags and hides private profiles ->
 *   the team leader searches by tag and invites -> the invitee accepts -> a plain member
 *   and a contractor do not get the search.
 * Other developers' tags are seeded with the service key. Throw-away users are created for
 * the run and deleted afterwards.
 * Skipped when Supabase is not configured or the profile_skills migration
 * (20261210100000_profile_skills.sql) is not applied.
 *
 * NOTE: written before the migration could be applied, so it has NOT been run yet.
 * See docs/CHECKPOINT-skills-tags.md.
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
  const email = `e2e-s-${runId}-${label}@example.com`;
  const name = `E2E ${label}`;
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

let skillIds = new Map<string, string>();
async function giveTags(profileId: string, slugs: string[]) {
  const rows = slugs.map((slug) => {
    const skill_id = skillIds.get(slug);
    if (!skill_id) throw new Error(`skill ${slug} is not in the catalog`);
    return { profile_id: profileId, skill_id };
  });
  const { error } = await admin!.from("profile_skills").insert(rows);
  if (error) throw new Error(`seed tags: ${error.message}`);
}

/** The result card of one developer (the list item that holds their name link). */
const cardOf = (page: Page, name: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("link", { name, exact: true }) });

/** Opens a category of the native filter and ticks one tag. */
async function pickFilterTag(form: ReturnType<Page["getByRole"]>, category: string, tag: string) {
  // The directory folds the tag list into one section; open it first when the category is hidden.
  const section = form.getByText("Filtrar por tecnologia");
  const first = form.getByText(category, { exact: false }).first();
  // The list streams in: wait for either the folded section or the category before deciding.
  await expect(section.or(first).first()).toBeVisible();
  if (!(await first.isVisible())) await section.click();
  await first.click();
  await form.getByLabel(tag, { exact: true }).check();
}

test.describe.configure({ mode: "serial" });

test.describe("skill tags: profile, directory and team search", () => {
  test.skip(!configured, "Supabase is not configured");

  test.beforeAll(async () => {
    const table = await admin!.from("profile_skills").select("profile_id").limit(1);
    // The functions are not executable by the service role, so a missing one shows as PGRST202.
    const fn = await admin!.rpc("search_developers", {});
    ready = !table.error && fn.error?.code !== "PGRST202";
  });

  test.afterAll(async () => {
    if (!admin) return;
    // Teams keep their leader (on delete restrict), so they go first; invitations cascade.
    await admin.from("teams").delete().in("leader_id", createdIds);
    for (const id of createdIds) await admin.auth.admin.deleteUser(id); // tags cascade
  });

  test.beforeEach(({ isMobile }) => {
    test.skip(!ready, "The profile_skills migration is not applied to the Supabase project");
    test.skip(isMobile, "Journey runs on desktop only");
  });

  let client: Account;
  let dev: Account; // picks tags in the UI and leads the team
  let peer1: Account; // react + nodejs
  let peer2: Account; // react only
  let hidden: Account; // react, but a private profile
  let maxed: Account; // already at the 15-tag limit
  let teamUrl: string;

  test("a developer picks tags in the profile and a visitor sees them on the public profile", async ({ page, browser }) => {
    const catalog = await admin!.from("skills").select("id, slug");
    skillIds = new Map((catalog.data ?? []).map((s) => [s.slug as string, s.id as string]));

    client = await makeUser("client", "client");
    dev = await makeUser("dev", "developer");
    peer1 = await makeUser("peer1", "developer");
    peer2 = await makeUser("peer2", "developer");
    hidden = await makeUser("hidden", "developer");
    maxed = await makeUser("maxed", "developer");

    await giveTags(peer1.id, ["react", "nodejs"]);
    await giveTags(peer2.id, ["react"]);
    await giveTags(hidden.id, ["react"]);
    await admin!.from("profiles").update({ is_public: false }).eq("id", hidden.id);
    await giveTags(maxed.id, [...skillIds.keys()].slice(0, 15));

    await signIn(page, dev.email);
    await page.goto("/perfil");
    await expect(page.getByRole("heading", { name: "Habilidades" })).toBeVisible();
    await expect(page.getByText("0 de 15 selecionadas")).toBeVisible();

    await page.getByLabel("Buscar habilidade").fill("react");
    await page.getByRole("checkbox", { name: "React", exact: true }).click();
    await page.getByLabel("Buscar habilidade").fill("node");
    await page.getByRole("checkbox", { name: "Node.js", exact: true }).click();
    await expect(page.getByText("2 de 15 selecionadas")).toBeVisible();
    await page.getByRole("button", { name: "Salvar habilidades" }).click();
    await expect(page.getByText("Habilidades salvas.")).toBeVisible();

    // Saved for real: it survives a reload.
    await page.reload();
    await page.getByLabel("Buscar habilidade").fill("react");
    await expect(page.getByRole("checkbox", { name: "React", exact: true })).toBeChecked();
    await page.getByLabel("Buscar habilidade").fill("node");
    await expect(page.getByRole("checkbox", { name: "Node.js", exact: true })).toBeChecked();
    const profileResults = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(profileResults.violations).toEqual([]);

    // A visitor sees the tags (and the self-declared notice) on the public profile.
    const visitorContext = await browser.newContext();
    const visitor = await visitorContext.newPage();
    await visitor.goto(`/desenvolvedores/${dev.id}`);
    const tags = visitor.getByRole("region", { name: "Habilidades" });
    await expect(tags.getByText("React", { exact: true })).toBeVisible();
    await expect(tags.getByText("Node.js", { exact: true })).toBeVisible();
    await expect(visitor.getByText("Habilidades informadas pela própria pessoa.")).toBeVisible();
    const publicResults = await new AxeBuilder({ page: visitor }).withTags(WCAG).analyze();
    expect(publicResults.violations).toEqual([]);

    // A private profile shows nothing to a visitor, tags included.
    await visitor.goto(`/desenvolvedores/${hidden.id}`);
    await expect(visitor.getByText("Página não encontrada")).toBeVisible();
    await expect(visitor.getByText("React", { exact: true })).toHaveCount(0);
    await visitorContext.close();
  });

  test("the profile blocks new tags at the limit of 15", async ({ page }) => {
    await signIn(page, maxed.email);
    await page.goto("/perfil");
    await expect(page.getByText(/15 de 15 selecionadas\. Limite atingido/)).toBeVisible();
    await expect(page.getByRole("checkbox", { disabled: true }).first()).toBeVisible();
  });

  test("a contractor has no tag section in the profile", async ({ page }) => {
    await signIn(page, client.email);
    await page.goto("/perfil");
    await expect(page.getByRole("heading", { name: "Meu perfil" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Habilidades" })).toHaveCount(0);
  });

  test("the directory is for signed-in users only", async ({ page }) => {
    await page.goto("/desenvolvedores?tag=react");
    await expect(page).toHaveURL(/\/entrar\?next=.*desenvolvedores/);
  });

  test("the directory filters by all the chosen tags and hides private profiles", async ({ page }) => {
    await signIn(page, client.email);
    await page.goto("/desenvolvedores");
    await expect(page.getByRole("heading", { level: 1, name: "Desenvolvedores" })).toBeVisible();

    // Through the form: tick React and filter.
    const form = page.getByRole("search", { name: "Filtrar desenvolvedores por habilidade" });
    await pickFilterTag(form, "Front-end", "React");
    await form.getByRole("button", { name: "Filtrar" }).click();
    await expect(page).toHaveURL(/tag=react/);
    await expect(page.getByText(/desenvolvedores? encontrados? com React\./)).toBeVisible();
    await expect(cardOf(page, peer1.name)).toBeVisible();
    await expect(cardOf(page, peer2.name)).toBeVisible();
    await expect(cardOf(page, dev.name)).toBeVisible();
    await expect(cardOf(page, hidden.name)).toHaveCount(0); // private profile
    await expect(page.getByRole("link", { name: client.name, exact: true })).toHaveCount(0); // contractors never listed
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);

    // Two tags: only who has BOTH (peer1 and dev have React and Node.js; peer2 has only React).
    await page.goto("/desenvolvedores?tag=react&tag=nodejs");
    await expect(cardOf(page, peer1.name)).toBeVisible();
    await expect(cardOf(page, dev.name)).toBeVisible();
    await expect(cardOf(page, peer2.name)).toHaveCount(0);

    // An unknown tag in the link is ignored, with a notice.
    await page.goto("/desenvolvedores?tag=cobol&tag=react");
    await expect(page.getByText(/Uma habilidade do link não existe/)).toBeVisible();
    await expect(cardOf(page, peer2.name)).toBeVisible();

    // A page past the end goes back to the first one.
    await page.goto("/desenvolvedores?tag=react&page=999");
    await expect(page).not.toHaveURL(/page=999/);
    await expect(cardOf(page, peer2.name)).toBeVisible();

    // The card leads to the public profile with the tags.
    await cardOf(page, peer1.name).getByRole("link", { name: peer1.name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/desenvolvedores/${peer1.id}$`));
    await expect(page.getByRole("heading", { name: "Habilidades" })).toBeVisible();
  });

  test("the team leader searches by tag and invites; the invitee accepts", async ({ page, browser }) => {
    await signIn(page, dev.email);
    await page.goto("/equipes");
    await page.getByLabel("Nome da equipe").fill(`Equipe ${runId}`);
    await page.getByRole("button", { name: "Criar equipe" }).click();
    await page.waitForURL(/\/equipes\/[0-9a-f-]{36}$/);
    teamUrl = new URL(page.url()).pathname;

    await expect(page.getByRole("heading", { name: "Buscar por habilidade" })).toBeVisible();
    await expect(page.getByText(/Escolha uma ou mais habilidades/)).toBeVisible();

    const form = page.getByRole("search", { name: "Buscar desenvolvedores por habilidade para convidar" });
    await pickFilterTag(form, "Front-end", "React");
    await form.getByRole("button", { name: "Filtrar" }).click();
    await expect(page).toHaveURL(/tag=react/);

    await expect(cardOf(page, peer1.name)).toBeVisible();
    await expect(cardOf(page, peer2.name)).toBeVisible();
    await expect(cardOf(page, hidden.name)).toHaveCount(0); // private profile never offered
    await expect(cardOf(page, dev.name).getByText("Já é integrante da equipe.")).toBeVisible(); // the leader
    const teamResults = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(teamResults.violations).toEqual([]);

    await cardOf(page, peer1.name).getByRole("button", { name: "Convidar para a equipe" }).click();
    await expect(cardOf(page, peer1.name).getByText("Convite pendente.")).toBeVisible();
    // The other candidate can still be invited.
    await expect(cardOf(page, peer2.name).getByRole("button", { name: "Convidar para a equipe" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Convites pendentes" })).toBeVisible();

    // The invitee accepts.
    const other = await browser.newPage();
    await signIn(other, peer1.email);
    await other.goto("/equipes");
    await expect(other.getByText(/convidou você para a equipe/)).toBeVisible();
    await other.getByRole("button", { name: "Aceitar" }).click();
    // The button disappears as soon as the action STARTS, so it proves nothing: closing the page then
    // aborts the request and the leader still sees a team of one. The invitation text only goes away
    // once the server recorded the answer and the page was refreshed.
    await expect(other.getByText(/convidou você para a equipe/)).toBeHidden({ timeout: 15_000 });
    await other.close();

    // Now the leader sees them as a member. Reload (same URL, so a goto would not refetch) until the
    // answer is visible, so a slow server does not make this flaky.
    await expect(async () => {
      await page.reload();
      await expect(cardOf(page, peer1.name).getByText("Já é integrante da equipe.")).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
  });

  test("a plain member and a contractor do not get the tag search", async ({ page, browser }) => {
    // peer1 is a member now, but not the leader.
    await signIn(page, peer1.email);
    await page.goto(teamUrl);
    await expect(page.getByRole("heading", { name: /Integrantes/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Buscar por habilidade" })).toHaveCount(0);

    const contractor = await browser.newPage();
    await signIn(contractor, client.email);
    await contractor.goto(teamUrl);
    // D-86: someone outside the team gets the public page, or a 404 while the team is private. Never the management view.
    await expect(contractor.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
    await expect(contractor.getByRole("heading", { name: "Buscar por habilidade" })).toHaveCount(0);
    await contractor.close();
  });
});
