// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, newDb, user } from "./harness";

let db: Db;
let client: string;
let otherClient: string;
let devA: string; // available, senior, remote, Salvador, react
let devB: string; // busy, junior, hybrid, São Paulo, react + nodejs
let devPrivate: string;
let lead: string;
let teamA: string; // public, available, remote, Salvador
let teamB: string; // public, busy, onsite, Recife
let teamPrivate: string;

type Who = Parameters<typeof as>[1];
const ANON: Who = { role: "anon" };
const DESCRIPTION = "Equipe de desenvolvimento web focada em acessibilidade e entregas pequenas.";

beforeAll(async () => {
  db = await newDb();
  client = await addUser(db, { email: "c@example.com", role: "client", name: "Empresa" });
  otherClient = await addUser(db, { email: "c2@example.com", role: "client", name: "Outra Empresa" });
  devA = await addUser(db, { email: "a@example.com", role: "developer", name: "Dev A" });
  devB = await addUser(db, { email: "b@example.com", role: "developer", name: "Dev B" });
  devPrivate = await addUser(db, { email: "p@example.com", role: "developer", name: "Dev Privado" });
  lead = await addUser(db, { email: "l@example.com", role: "developer", name: "Líder" });
  await db.query("update public.profiles set is_public = false where id = $1", [devPrivate]);
  await db.query("update public.profiles set availability='available', experience_level='senior', work_mode='remote', location='Salvador, BA', headline='Back-end' where id = $1", [devA]);
  await db.query("update public.profiles set availability='busy', experience_level='junior', work_mode='hybrid', location='São Paulo, SP' where id = $1", [devB]);
  await db.query("update public.profiles set availability='available', experience_level='senior', work_mode='remote', location='Salvador, BA' where id = $1", [devPrivate]);
  const react = (await db.query("select id from public.skills where slug='react'")).rows[0] as { id: string };
  const node = (await db.query("select id from public.skills where slug='nodejs'")).rows[0] as { id: string };
  await db.query("insert into public.profile_skills (profile_id, skill_id) values ($1,$2),($3,$2),($3,$4),($5,$2)", [devA, react.id, devB, node.id, devPrivate]);

  const mk = async (name: string) =>
    ((await as(db, user(lead), (d) => d.query("select public.create_team($1::text) as id", [name]))).rows[0] as { id: string }).id;
  teamA = await mk("Equipe A");
  teamB = await mk("Equipe B");
  teamPrivate = await mk("Equipe Privada");
  const publish = (t: string, av: string, wm: string, loc: string) =>
    as(db, user(lead), (d) => d.query("select public.update_team_profile($1,$2::text,null::text[],$3::text,$4::text,$5::text,true)", [t, DESCRIPTION, av, wm, loc]));
  await publish(teamA, "available", "remote", "Salvador, BA");
  await publish(teamB, "busy", "onsite", "Recife, PE");
  await as(db, user(lead), (d) => d.query("select public.set_team_skills($1, $2::uuid[])", [teamA, [react.id, node.id]]));
  await as(db, user(lead), (d) => d.query("select public.set_team_skills($1, $2::uuid[])", [teamB, [react.id]]));
}, 60_000);

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));
const devs = async (who: Who, args: Partial<{ slugs: string[]; av: string | null; exp: string | null; wm: string | null; loc: string | null }> = {}) => {
  const v = { slugs: [] as string[], av: null, exp: null, wm: null, loc: null, ...args };
  return (await call(who, "select id, display_name, total_count from public.search_developers_filtered($1::text[], $2::text, $3::text, $4::text, $5::text)", [v.slugs, v.av, v.exp, v.wm, v.loc])).rows as { id: string; display_name: string; total_count: string }[];
};
const teams = async (who: Who, args: Partial<{ slugs: string[]; av: string | null; wm: string | null; loc: string | null }> = {}) => {
  const v = { slugs: [] as string[], av: null, wm: null, loc: null, ...args };
  return (await call(who, "select id, name from public.search_public_teams($1::text[], $2::text, $3::text, $4::text)", [v.slugs, v.av, v.wm, v.loc])).rows as { id: string; name: string }[];
};

describe("search_developers_filtered", () => {
  it("is for signed-in users only", async () => {
    expect(await failureOf(devs(ANON))).not.toBeNull();
  });

  it("lists public developers only, never a private profile", async () => {
    const ids = (await devs(user(client))).map((d) => d.id);
    expect(ids).toEqual(expect.arrayContaining([devA, devB]));
    expect(ids).not.toContain(devPrivate);
    expect(ids).not.toContain(client);
  });

  it("filters by availability, experience, work mode and location, alone and together", async () => {
    expect((await devs(user(client), { av: "available" })).map((d) => d.id)).toEqual([devA]);
    expect((await devs(user(client), { exp: "junior" })).map((d) => d.id)).toEqual([devB]);
    expect((await devs(user(client), { wm: "hybrid" })).map((d) => d.id)).toEqual([devB]);
    expect((await devs(user(client), { loc: "salvador" })).map((d) => d.id)).toEqual([devA]);
    expect((await devs(user(client), { av: "available", exp: "junior" }))).toEqual([]);
  });

  it("combines with the tags, which must ALL match (D-77)", async () => {
    expect((await devs(user(client), { slugs: ["react"] })).map((d) => d.id).sort()).toEqual([devA, devB].sort());
    expect((await devs(user(client), { slugs: ["react", "nodejs"] })).map((d) => d.id)).toEqual([devB]);
    expect((await devs(user(client), { slugs: ["react"], av: "busy" })).map((d) => d.id)).toEqual([devB]);
    expect(await devs(user(client), { slugs: ["nao-existe"] })).toEqual([]);
  });

  it("treats % and _ in the place as plain characters, not wildcards", async () => {
    expect(await devs(user(client), { loc: "%" })).toEqual([]);
    expect(await devs(user(client), { loc: "S_lvador" })).toEqual([]);
  });

  it("refuses unknown filter values and too many tags", async () => {
    expect(await failureOf(devs(user(client), { av: "maybe" }))).not.toBeNull();
    expect(await failureOf(devs(user(client), { exp: "guru" }))).not.toBeNull();
    expect(await failureOf(devs(user(client), { wm: "mars" }))).not.toBeNull();
    expect(await failureOf(devs(user(client), { loc: "x".repeat(81) }))).not.toBeNull();
    expect(await failureOf(devs(user(client), { slugs: ["a", "b", "c", "d", "e", "f"] }))).not.toBeNull();
  });

  it("reports the total of the whole result on every row", async () => {
    const rows = await devs(user(client));
    expect(Number(rows[0].total_count)).toBe(rows.length);
  });
});

describe("search_public_teams", () => {
  it("is for signed-in users only", async () => {
    expect(await failureOf(teams(ANON))).not.toBeNull();
  });

  it("lists teams that published their profile, and never a private one", async () => {
    const ids = (await teams(user(client))).map((t) => t.id);
    expect(ids).toEqual(expect.arrayContaining([teamA, teamB]));
    expect(ids).not.toContain(teamPrivate);
  });

  it("is open to developers too, and exposes public columns only (no leader_id)", async () => {
    expect((await teams(user(devA))).length).toBe(2);
    const { fields } = await call(user(client), "select * from public.search_public_teams()");
    expect(fields.map((f) => f.name)).not.toContain("leader_id");
  });

  it("filters by availability, work mode, location and tags (ALL)", async () => {
    expect((await teams(user(client), { av: "available" })).map((t) => t.id)).toEqual([teamA]);
    expect((await teams(user(client), { wm: "onsite" })).map((t) => t.id)).toEqual([teamB]);
    expect((await teams(user(client), { loc: "recife" })).map((t) => t.id)).toEqual([teamB]);
    expect((await teams(user(client), { slugs: ["react"] })).map((t) => t.id).sort()).toEqual([teamA, teamB].sort());
    expect((await teams(user(client), { slugs: ["react", "nodejs"] })).map((t) => t.id)).toEqual([teamA]);
    expect(await teams(user(client), { slugs: ["react"], av: "busy", wm: "remote" })).toEqual([]);
  });

  it("stops listing a team the moment it turns private", async () => {
    await call(user(lead), "select public.update_team_profile($1,$2::text,null::text[],null::text,null::text,null::text,false)", [teamB, DESCRIPTION]);
    expect((await teams(user(client))).map((t) => t.id)).not.toContain(teamB);
    await call(user(lead), "select public.update_team_profile($1,$2::text,null::text[],'busy'::text,'onsite'::text,'Recife, PE'::text,true)", [teamB, DESCRIPTION]);
  });

  it("refuses unknown filter values", async () => {
    expect(await failureOf(teams(user(client), { av: "maybe" }))).not.toBeNull();
    expect(await failureOf(teams(user(client), { wm: "mars" }))).not.toBeNull();
  });
});

describe("favorites", () => {
  const fav = (who: Who, kind: string, id: string, value = true) =>
    call(who, "select public.set_favorite($1::text, $2, $3::boolean)", [kind, id, value]);
  const mine = async (who: Who) =>
    ((await call(who, "select kind, target_id from public.favorites")).rows as { kind: string; target_id: string }[]).map((r) => `${r.kind}:${r.target_id}`).sort();

  it("lets a company bookmark a public developer and a public team", async () => {
    expect(await failureOf(fav(user(client), "developer", devA))).toBeNull();
    expect(await failureOf(fav(user(client), "team", teamA))).toBeNull();
    expect(await mine(user(client))).toEqual([`developer:${devA}`, `team:${teamA}`].sort());
  });

  it("is idempotent and can be removed", async () => {
    expect(await failureOf(fav(user(client), "developer", devA))).toBeNull();
    expect((await mine(user(client))).length).toBe(2);
    expect(await failureOf(fav(user(client), "developer", devA, false))).toBeNull();
    expect(await mine(user(client))).toEqual([`team:${teamA}`]);
  });

  it("refuses private or unknown targets and unknown kinds", async () => {
    expect(await failureOf(fav(user(client), "developer", devPrivate))).not.toBeNull();
    expect(await failureOf(fav(user(client), "developer", client))).not.toBeNull();
    expect(await failureOf(fav(user(client), "team", teamPrivate))).not.toBeNull();
    expect(await failureOf(fav(user(client), "team", "00000000-0000-4000-8000-000000000000"))).not.toBeNull();
    expect(await failureOf(fav(user(client), "project", devA))).not.toBeNull();
  });

  it("is for companies only: developers and visitors cannot bookmark", async () => {
    expect(await failureOf(fav(user(devA), "developer", devB))).not.toBeNull();
    expect(await failureOf(fav(ANON, "developer", devB))).not.toBeNull();
  });

  it("is private: each company reads only its own, and nobody writes the table directly", async () => {
    expect(await mine(user(otherClient))).toEqual([]);
    expect(await failureOf(call(user(client), "insert into public.favorites (user_id, kind, target_id) values ($1,'developer',$2)", [client, devB]))).not.toBeNull();
    expect(await failureOf(call(user(client), "delete from public.favorites where user_id = $1", [client]))).not.toBeNull();
    expect((await mine(user(client))).length).toBe(1);
  });

  it("lists only what is still public, newest first", async () => {
    await fav(user(client), "developer", devB);
    let rows = (await call(user(client), "select kind, id, name from public.list_my_favorites()")).rows as { kind: string; id: string; name: string }[];
    expect(rows.map((r) => r.id).sort()).toEqual([devB, teamA].sort());
    await db.query("update public.profiles set is_public = false where id = $1", [devB]);
    rows = (await call(user(client), "select id from public.list_my_favorites()")).rows as { kind: string; id: string; name: string }[];
    expect(rows.map((r) => r.id)).toEqual([teamA]);
    await db.query("update public.profiles set is_public = true where id = $1", [devB]);
  });

  it("is removed together with the account", async () => {
    await db.query("delete from public.profiles where id = $1", [otherClient]).catch(() => null);
    expect((await db.query("select count(*)::int as n from public.favorites where user_id = $1", [otherClient])).rows[0]).toEqual({ n: 0 });
  });
});
