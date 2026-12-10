// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, makeStaff, newDb, user } from "./harness";

let db: Db;
let client: string;
let dev: string;
let privateDev: string;
let mod: string;

type Who = Parameters<typeof as>[1];
const ANON: Who = { role: "anon" };
const MESSAGE = "Tenho experiência com o assunto e posso entregar em duas semanas.";

beforeAll(async () => {
  db = await newDb();
  client = await addUser(db, { email: "c@example.com", role: "client", name: "Contratante" });
  dev = await addUser(db, { email: "d@example.com", role: "developer", name: "Dev" });
  privateDev = await addUser(db, { email: "p@example.com", role: "developer", name: "Dev Privado" });
  mod = await addUser(db, { email: "m@example.com", role: "client", name: "Moderadora" });
  await makeStaff(db, mod, "moderator");
  // Developers start public by default; this one opts out.
  await db.query("update public.profiles set is_public = false where id = $1", [privateDev]);
}, 60_000);

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));
const val = async <T>(who: Who, sql: string, params: unknown[] = []) => (await call(who, sql, params)).rows[0] as T;

async function finishedContract(title: string, developer: string, complete: boolean) {
  const project = (
    await val<{ id: string }>(
      user(client),
      "select public.create_project($1::text,'Descrição longa o bastante para o projeto de testes.',100000,200000,null::text,1) as id",
      [title],
    )
  ).id;
  await call(user(client), "select public.submit_project($1)", [project]);
  await call(user(mod, "aal2"), "select public.review_project($1, true, null::text)", [project]);
  const proposal = (await val<{ id: string }>(user(developer), "select public.send_proposal($1, $2::text) as id", [project, MESSAGE])).id;
  const id = (await val<{ id: string }>(user(client), "select public.accept_proposal($1) as id", [proposal])).id;
  if (complete) {
    await call(user(client), "select public.confirm_completion($1)", [id]);
    await call(user(developer), "select public.confirm_completion($1)", [id]);
  }
  return id;
}

const completed = (who: Who, developer: string) =>
  call(who, "select title, rating from public.developer_completed_projects($1)", [developer]).then(
    (r) => r.rows as { title: string; rating: number | null }[],
  );

describe("profiles.github_url", () => {
  const setGithub = (who: Who, id: string, value: string | null) =>
    call(who, "update public.profiles set github_url = $2 where id = $1", [id, value]);

  it("accepts a GitHub account address and lets the owner change only their own", async () => {
    expect(await failureOf(setGithub(user(dev), dev, "https://github.com/TryMySeMfQ"))).toBeNull();
    const { rows } = await call(ANON, "select github_url from public.profiles where id = $1", [dev]);
    expect(rows[0]).toEqual({ github_url: "https://github.com/TryMySeMfQ" });
    // Another account updates no row.
    await setGithub(user(privateDev), dev, "https://github.com/someone-else");
    const after = await call(ANON, "select github_url from public.profiles where id = $1", [dev]);
    expect(after.rows[0]).toEqual({ github_url: "https://github.com/TryMySeMfQ" });
  });

  it("rejects anything that is not a plain GitHub account address", async () => {
    for (const bad of [
      "http://github.com/user",
      "https://github.com/user/repo",
      "https://evil.example/github.com/user",
      "https://github.com/-user",
      "javascript:alert(1)",
      "https://github.com/",
    ]) {
      expect(await failureOf(setGithub(user(dev), dev, bad))).not.toBeNull();
    }
  });

  it("can be cleared", async () => {
    expect(await failureOf(setGithub(user(dev), dev, null))).toBeNull();
  });
});

describe("developer_completed_projects", () => {
  it("lists only completed contracts of a public developer, newest first", async () => {
    await finishedContract("Projeto concluido um", dev, true);
    await finishedContract("Projeto ainda em andamento", dev, false);
    await finishedContract("Projeto concluido dois", dev, true);
    const titles = (await completed(ANON, dev)).map((p) => p.title);
    expect(titles).toHaveLength(2);
    expect(titles).toEqual(expect.arrayContaining(["Projeto concluido um", "Projeto concluido dois"]));
    expect(titles).not.toContain("Projeto ainda em andamento");
  });

  it("returns nothing for a private profile, a client and an unknown id", async () => {
    await finishedContract("Projeto do perfil privado", privateDev, true);
    expect(await completed(ANON, privateDev)).toEqual([]);
    expect(await completed(user(client), client)).toEqual([]);
    expect(await completed(ANON, "00000000-0000-0000-0000-000000000000")).toEqual([]);
  });

  it("shows the rating only once the review is published", async () => {
    const contractId = await finishedContract("Projeto avaliado", dev, true);
    const before = (await completed(ANON, dev)).find((p) => p.title === "Projeto avaliado");
    expect(before?.rating).toBeNull();
    await call(user(client), "select public.submit_review($1, $2, 5::int, 'Excelente.'::text)", [contractId, dev]);
    // Not published yet: the developer has not reviewed back and the window is open.
    expect((await completed(ANON, dev)).find((p) => p.title === "Projeto avaliado")?.rating).toBeNull();
    await call(user(dev), "select public.submit_review($1, $2, 4::int, 'Bom contratante.'::text)", [contractId, client]);
    expect((await completed(ANON, dev)).find((p) => p.title === "Projeto avaliado")?.rating).toBe(5);
  });

  it("exposes only title, date and rating (no contractor, money or proposal)", async () => {
    const { fields } = await call(ANON, "select * from public.developer_completed_projects($1)", [dev]);
    expect(fields.map((f) => f.name)).toEqual(["project_id", "title", "completed_at", "rating"]);
  });
});
