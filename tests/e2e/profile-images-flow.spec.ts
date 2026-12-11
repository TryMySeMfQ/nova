import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import { totp } from "../support/totp";

/**
 * Image upload with moderator preview (ADR 0009, D-96 to D-98) against the real Supabase project and its Storage.
 * Throw-away users and files, deleted afterwards. Skipped when Supabase is not configured or migration
 * 20261217100000_profile_images.sql is missing.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const configured = Boolean(url && secretKey && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const admin = configured ? createClient(url!, secretKey!, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

const WCAG = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const runId = randomUUID().slice(0, 8);
const password = `E2e-${randomUUID()}`;
const createdIds: string[] = [];
let ready = false;

type Account = { id: string; email: string; name: string };

async function makeUser(label: string, role: "developer" | "client"): Promise<Account> {
  const email = `e2e-img-${runId}-${label}@example.com`;
  const name = `E2E img ${label} ${runId}`;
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

/** A real, valid PNG of one color. */
function makePng(width: number, height: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0x7a)]);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

const SIGNED_IMAGE = 'img[src*="/storage/v1/object/sign/images/"]';

test.describe.configure({ mode: "serial" });

test.describe("profile images", () => {
  test.skip(!configured, "Supabase is not configured");

  let dev: Account;
  let company: Account;
  let moderator: Account;

  test.beforeAll(async () => {
    const probe = await admin!.from("profile_images").select("status").limit(1);
    ready = !probe.error;
    if (!ready) return;
    dev = await makeUser("dev", "developer");
    company = await makeUser("empresa", "client");
    moderator = await makeUser("mod", "client");
    await admin!.from("staff_members").insert({ user_id: moderator.id, role: "moderator" });
    expect((await admin!.from("profiles").update({ is_public: true }).eq("id", company.id)).error).toBeNull();
  });

  test.afterAll(async () => {
    if (!admin) return;
    const paths = (await admin.from("profile_images").select("path").in("profile_id", createdIds)).data ?? [];
    if (paths.length > 0) await admin.storage.from("images").remove(paths.map((row) => row.path));
    for (const id of createdIds) await admin.auth.admin.deleteUser(id);
  });

  test.beforeEach(({ isMobile }) => {
    test.skip(!ready, "The profile_images migration is not applied to the Supabase project");
    test.skip(isMobile, "Journey runs on desktop only");
  });

  test("a developer is refused an SVG renamed to .png, then uploads a real photo that waits for the moderation", async ({ page }) => {
    await signIn(page, dev.email);
    const input = page.getByLabel(/Escolher foto de perfil/);
    await input.setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>') });
    await page.getByRole("button", { name: "Enviar", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Use uma imagem JPEG, PNG ou WebP." })).toBeVisible();

    await page.getByLabel(/Escolher foto de perfil/).setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: makePng(160, 160) });
    await page.getByRole("button", { name: "Enviar", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Imagem enviada." })).toBeVisible();
    await expect(page.getByText("Em análise pela moderação")).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
  });

  test("a company uploads a logo and a cover", async ({ page }) => {
    await signIn(page, company.email);
    await page.getByLabel(/Escolher logotipo/).setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: makePng(200, 200) });
    await page.getByRole("button", { name: "Enviar", exact: true }).first().click();
    await expect(page.getByText("Em análise pela moderação")).toBeVisible();
    await page.getByLabel(/Escolher capa/).setInputFiles({ name: "capa.png", mimeType: "image/png", buffer: makePng(800, 260) });
    await page.getByRole("button", { name: "Enviar", exact: true }).last().click();
    await expect(page.getByText("Em análise pela moderação")).toHaveCount(2);
  });

  test("nothing is public before approval", async ({ browser }) => {
    const anon = await browser.newPage();
    await anon.goto(`/desenvolvedores/${dev.id}`);
    await expect(anon.getByRole("heading", { name: dev.name })).toBeVisible();
    await expect(anon.locator(SIGNED_IMAGE)).toHaveCount(0);
    await anon.goto(`/empresas/${company.id}`);
    await expect(anon.locator(SIGNED_IMAGE)).toHaveCount(0);
    await anon.close();
  });

  test("a moderator approves the photo and the cover, and rejects the logo with a reason", async ({ page }) => {
    await signIn(page, moderator.email);
    await page.goto("/moderacao");
    await expect(page).toHaveURL(/\/conta\/seguranca/);
    await page.getByRole("button", { name: "Ativar verificação em duas etapas" }).click();
    const secret = (await page.locator("code").first().innerText()).trim();
    await page.getByLabel("Código de 6 números").fill(totp(secret));
    await page.getByRole("button", { name: "Confirmar" }).click();
    await page.waitForURL("**/moderacao");

    await page.goto("/moderacao/imagens");
    const photo = page.getByRole("listitem").filter({ hasText: `Foto de perfil de ${dev.name}` });
    await expect(photo.locator(SIGNED_IMAGE)).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
    await photo.getByRole("button", { name: "Aprovar" }).click();
    // Once reviewed the image leaves the queue, and the card with its message goes away.
    await expect(photo).toBeHidden();

    const cover = page.getByRole("listitem").filter({ hasText: `Capa de ${company.name}` });
    await cover.getByRole("button", { name: "Aprovar" }).click();
    await expect(cover).toBeHidden();

    const logo = page.getByRole("listitem").filter({ hasText: `Logotipo de ${company.name}` });
    await logo.getByRole("button", { name: "Rejeitar com motivo" }).click();
    await expect(logo.getByRole("alert")).toBeVisible();
    await logo.getByLabel("Motivo (obrigatório para rejeitar)").fill("Parece conter um documento.");
    await logo.getByRole("button", { name: "Rejeitar com motivo" }).click();
    await expect(logo).toBeHidden();
  });

  test("approved images are public, the rejected one is not, and the owner reads the reason", async ({ browser, page }) => {
    const anon = await browser.newPage();
    await anon.goto(`/desenvolvedores/${dev.id}`);
    await expect(anon.locator(SIGNED_IMAGE)).toHaveCount(1);
    await anon.goto(`/empresas/${company.id}`);
    await expect(anon.locator(SIGNED_IMAGE)).toHaveCount(1); // cover only; the logo was rejected
    await anon.close();

    await signIn(page, company.email);
    await expect(page.getByText("Não aprovada")).toBeVisible();
    await expect(page.getByText("Motivo: Parece conter um documento.")).toBeVisible();
    await expect(page.getByText("Aprovada", { exact: true })).toBeVisible();
  });

  test("the photo goes offline when the profile turns private, and the owner can remove an image", async ({ browser, page }) => {
    expect((await admin!.from("profiles").update({ is_public: false }).eq("id", dev.id)).error).toBeNull();
    const anon = await browser.newPage();
    await anon.goto(`/desenvolvedores/${dev.id}`);
    await expect(anon.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
    await expect(anon.locator(SIGNED_IMAGE)).toHaveCount(0);
    await anon.close();

    await signIn(page, company.email);
    await page.getByRole("button", { name: "Remover" }).first().click();
    await expect(page.getByRole("status").filter({ hasText: "Imagem removida." })).toBeVisible();
  });
});
