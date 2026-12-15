// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, makeStaff, newDb, user } from "./harness";

let db: Db;
let c1: string; // client, owner
let c2: string; // another client
let d1: string; // developer
let d2: string; // another developer
let mod: string; // moderator

let react: string;
let nodejs: string;
let python: string;
let docker: string; // used only where the tag's content doesn't matter, to avoid polluting the react/nodejs/python filter assertions below

type Who = Parameters<typeof as>[1];
const ANON: Who = { role: "anon" };

beforeAll(async () => {
  db = await newDb();
  c1 = await addUser(db, { email: "c1@example.com", role: "client", name: "Contratante Um" });
  c2 = await addUser(db, { email: "c2@example.com", role: "client", name: "Contratante Dois" });
  d1 = await addUser(db, { email: "d1@example.com", role: "developer", name: "Dev Um" });
  d2 = await addUser(db, { email: "d2@example.com", role: "developer", name: "Dev Dois" });
  mod = await addUser(db, { email: "mod@example.com", role: "client", name: "Moderadora" });
  await makeStaff(db, mod, "moderator");
  react = ((await db.query("select id from public.skills where slug='react'")).rows[0] as { id: string }).id;
  nodejs = ((await db.query("select id from public.skills where slug='nodejs'")).rows[0] as { id: string }).id;
  python = ((await db.query("select id from public.skills where slug='python'")).rows[0] as { id: string }).id;
  docker = ((await db.query("select id from public.skills where slug='docker'")).rows[0] as { id: string }).id;
}, 60_000);

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));

const createProject = (
  who: Who,
  o: Partial<{ title: string; description: string; min: number; max: number; note: string | null; slots: number; deadline: string | null; difficulty: string | null }> = {},
) =>
  as(db, who, async (d) => {
    const p = {
      title: "Aplicativo de gestão de estoque",
      description: "Preciso de um aplicativo web simples para controlar o estoque da minha loja.",
      min: 150000,
      max: 300000,
      note: null,
      slots: 1,
      deadline: null,
      difficulty: null,
      ...o,
    };
    const { rows } = await d.query<{ id: string }>(
      "select public.create_project($1::text,$2::text,$3::int,$4::int,$5::text,$6::int,$7::date,$8::text) as id",
      [p.title, p.description, p.min, p.max, p.note, p.slots, p.deadline, p.difficulty],
    );
    return rows[0].id;
  });

const submit = (who: Who, id: string) => call(who, "select public.submit_project($1)", [id]);
const review = (who: Who, id: string, approve: boolean) => call(who, "select public.review_project($1, $2, $3::text)", [id, approve, approve ? null : "Ajuste o escopo, por favor."]);

async function publishedProject(owner: Who, o: Parameters<typeof createProject>[1] = {}) {
  const id = await createProject(owner, o);
  await submit(owner, id);
  await review(user(mod, "aal2"), id, true);
  return id;
}

const setTags = (who: Who, projectId: string, skillIds: string[]) =>
  call(who, "select public.set_project_skills($1, $2::uuid[])", [projectId, skillIds]);
const tagsOf = async (projectId: string) =>
  ((await db.query<{ slug: string }>(
    "select s.slug from public.project_skills ps join public.skills s on s.id = ps.skill_id where ps.project_id = $1 order by s.slug",
    [projectId],
  )).rows).map((r) => r.slug);

describe("create_project / update_project with deadline and difficulty (D-108)", () => {
  it("accepts a deadline and a difficulty", async () => {
    const id = await createProject(user(c1), { deadline: "2027-01-10", difficulty: "mid" });
    const { rows } = await db.query<{ deadline: string; difficulty: string }>(
      "select deadline::text, difficulty from public.projects where id = $1", [id]);
    expect(rows[0]).toEqual({ deadline: "2027-01-10", difficulty: "mid" });
  });

  it("both are optional (null by default)", async () => {
    const id = await createProject(user(c1));
    const { rows } = await db.query<{ deadline: string | null; difficulty: string | null }>(
      "select deadline, difficulty from public.projects where id = $1", [id]);
    expect(rows[0]).toEqual({ deadline: null, difficulty: null });
  });

  it("rejects an unknown difficulty", async () => {
    expect((await failureOf(createProject(user(c1), { difficulty: "expert" })))?.code).toBe("23514");
  });

  it("update_project also accepts and rejects the same way", async () => {
    const id = await createProject(user(c1));
    const upd = call(user(c1), "select public.update_project($1,$2::text,$3::text,$4::int,$5::int,$6::text,$7::int,$8::date,$9::text)",
      [id, "Aplicativo de estoque", "Preciso de um aplicativo web simples para controlar o estoque da minha loja.", 1000, 2000, null, 1, "2027-02-01", "senior"]);
    expect(await failureOf(upd)).toBeNull();
    const { rows } = await db.query<{ deadline: string; difficulty: string }>(
      "select deadline::text, difficulty from public.projects where id = $1", [id]);
    expect(rows[0]).toEqual({ deadline: "2027-02-01", difficulty: "senior" });

    const bad = call(user(c1), "select public.update_project($1,$2::text,$3::text,$4::int,$5::int,$6::text,$7::int,$8::date,$9::text)",
      [id, "Aplicativo de estoque", "Preciso de um aplicativo web simples para controlar o estoque da minha loja.", 1000, 2000, null, 1, null, "guru"]);
    expect((await failureOf(bad))?.code).toBe("23514");
  });
});

describe("project technology tags (set_project_skills, D-108)", () => {
  it("the owner sets tags, which replace the previous set", async () => {
    const id = await createProject(user(c1));
    expect(await failureOf(setTags(user(c1), id, [react, nodejs]))).toBeNull();
    expect(await tagsOf(id)).toEqual(["nodejs", "react"]);
    expect(await failureOf(setTags(user(c1), id, [python]))).toBeNull();
    expect(await tagsOf(id)).toEqual(["python"]);
    expect(await failureOf(setTags(user(c1), id, []))).toBeNull();
    expect(await tagsOf(id)).toEqual([]);
  });

  it("rejects more than 10 tags, an unknown id and a duplicate id", async () => {
    const id = await createProject(user(c1));
    const many = Array.from({ length: 11 }, () => react);
    expect((await failureOf(setTags(user(c1), id, many)))?.message).toMatch(/too_many_project_skills/);
    expect((await failureOf(setTags(user(c1), id, ["00000000-0000-4000-8000-000000000000"])))?.message).toMatch(/invalid_skills/);
    expect((await failureOf(setTags(user(c1), id, [react, react])))?.message).toMatch(/invalid_skills/);
  });

  it("only the owner can set tags: another client and a developer cannot", async () => {
    const id = await createProject(user(c1));
    expect((await failureOf(setTags(user(c2), id, [react])))?.code).toBe("P0002");
    expect((await failureOf(setTags(user(d1), id, [react])))?.code).toBe("42501");
  });

  it("a tag is visible where the project is: public once published, owner-only before that", async () => {
    const id = await createProject(user(c1));
    // A tag not used by the search_published_projects filter tests below, which scan every
    // published project in this shared db: this one must not count as a "react" match there.
    await setTags(user(c1), id, [docker]);
    for (const who of [ANON, user(c2), user(d1)]) {
      expect((await call(who, "select 1 from public.project_skills where project_id = $1", [id])).rows).toEqual([]);
    }
    expect((await call(user(c1), "select 1 from public.project_skills where project_id = $1", [id])).rows.length).toBe(1);

    await submit(user(c1), id);
    await review(user(mod, "aal2"), id, true);
    for (const who of [ANON, user(c2), user(d1)]) {
      expect((await call(who, "select 1 from public.project_skills where project_id = $1", [id])).rows.length).toBe(1);
    }
  });
});

describe("search_published_projects (D-108)", () => {
  it("filters by technology, ALL tags must match", async () => {
    const a = await publishedProject(user(c1), { title: "Loja com React e Node" });
    await setTags(user(c1), a, [react, nodejs]);
    const b = await publishedProject(user(c1), { title: "Painel só com React" });
    await setTags(user(c1), b, [react]);

    const bySlugs = async (slugs: string[]) =>
      ((await call(ANON, "select id from public.search_published_projects(null,null,$1::text[])", [slugs])).rows as { id: string }[]).map((r) => r.id);

    expect((await bySlugs(["react"])).sort()).toEqual([a, b].sort());
    expect(await bySlugs(["react", "nodejs"])).toEqual([a]);
    expect(await bySlugs(["python"])).toEqual([]);
  });

  it("filters by desired level and by deadline", async () => {
    const senior = await publishedProject(user(c1), { title: "Projeto sênior", difficulty: "senior", deadline: "2027-03-01" });
    const junior = await publishedProject(user(c1), { title: "Projeto júnior", difficulty: "junior", deadline: "2027-06-01" });

    const byDifficulty = async (difficulty: string) =>
      ((await call(ANON, "select id from public.search_published_projects(null,null,'{}',$1::text)", [difficulty])).rows as { id: string }[]).map((r) => r.id);
    expect(await byDifficulty("senior")).toEqual([senior]);
    expect(await byDifficulty("junior")).toEqual([junior]);

    const byDeadline = async (before: string) =>
      ((await call(ANON, "select id from public.search_published_projects(null,null,'{}',null,$1::date)", [before])).rows as { id: string }[]).map((r) => r.id);
    expect(await byDeadline("2027-03-15")).toEqual([senior]);
    expect((await byDeadline("2027-12-31")).sort()).toEqual([senior, junior].sort());
  });

  it("combines text search and minimum pay with the new filters", async () => {
    const id = await publishedProject(user(c1), { title: "Aplicativo de estoque avançado", min: 500000, max: 600000, difficulty: "mid" });
    const rows = await call(ANON, "select id from public.search_published_projects($1::text,$2::int,'{}',$3::text)", ["estoque avançado", 400000, "mid"]);
    expect((rows.rows as { id: string }[]).map((r) => r.id)).toEqual([id]);
    const missed = await call(ANON, "select id from public.search_published_projects($1::text,$2::int)", ["estoque avançado", 900000]);
    expect(missed.rows).toEqual([]);
  });

  it("refuses more than 5 tags", async () => {
    const slugs = ["react", "nodejs", "python", "java", "golang", "php"];
    const failure = await failureOf(call(ANON, "select 1 from public.search_published_projects(null,null,$1::text[])", [slugs]));
    expect(failure?.message).toMatch(/too_many_filters/);
  });

  it("favorites-only requires a signed-in developer, and only returns their own favorites", async () => {
    // Uses d2, not d1: d1's favorites are asserted on exactly in the "favorites" describe below,
    // in this same shared db.
    const favored = await publishedProject(user(c1), { title: "Projeto favoritado" });
    await publishedProject(user(c1), { title: "Projeto não favoritado" });
    expect(await failureOf(call(ANON, "select 1 from public.search_published_projects(null,null,'{}',null,null,true)"))).not.toBeNull();

    await call(user(d2), "select public.set_favorite('project', $1, true)", [favored]);
    const rows = await call(user(d2), "select id from public.search_published_projects(null,null,'{}',null,null,true)");
    expect((rows.rows as { id: string }[]).map((r) => r.id)).toEqual([favored]);
  });
});

describe("favorites: a developer can bookmark a project (D-108)", () => {
  const fav = (who: Who, id: string, value = true) => call(who, "select public.set_favorite('project', $1, $2::boolean)", [id, value]);
  const mine = async (who: Who) =>
    ((await call(who, "select kind, target_id from public.favorites")).rows as { kind: string; target_id: string }[]).map((r) => `${r.kind}:${r.target_id}`);

  it("a developer bookmarks a published project", async () => {
    const id = await publishedProject(user(c1));
    expect(await failureOf(fav(user(d1), id))).toBeNull();
    expect(await mine(user(d1))).toEqual([`project:${id}`]);
    await fav(user(d1), id, false); // leaves d1 clean for the other tests in this describe
  });

  it("a company cannot bookmark a project (D-108 keeps its own favoriting by role)", async () => {
    const id = await publishedProject(user(c1));
    expect((await failureOf(fav(user(c2), id)))?.code).toBe("42501");
  });

  it("refuses a draft/unpublished project", async () => {
    const id = await createProject(user(c1));
    expect(await failureOf(fav(user(d1), id))).not.toBeNull();
  });

  it("is idempotent and removable, and appears in list_my_favorites", async () => {
    const id = await publishedProject(user(c1), { title: "Projeto para a lista" });
    await fav(user(d1), id);
    await fav(user(d1), id);
    expect(await mine(user(d1))).toEqual([`project:${id}`]);
    const rows = (await call(user(d1), "select kind, id, name from public.list_my_favorites()")).rows as { kind: string; id: string; name: string }[];
    expect(rows.some((r) => r.kind === "project" && r.id === id)).toBe(true);
    expect(await failureOf(fav(user(d1), id, false))).toBeNull();
    expect(await mine(user(d1))).toEqual([]);
  });
});
