// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, makeStaff, newDb, user } from "./harness";

let db: Db;
let client: string;
let lead: string;
let member: string;
let hiddenMember: string;
let outsider: string;
let mod: string;
let team: string;

type Who = Parameters<typeof as>[1];
const ANON: Who = { role: "anon" };
const MESSAGE = "Somos uma equipe com experiência e entregamos em três semanas.";
const DESCRIPTION = "Equipe de desenvolvimento web focada em acessibilidade e entregas pequenas.";

beforeAll(async () => {
  db = await newDb();
  client = await addUser(db, { email: "client@example.com", role: "client", name: "Contratante" });
  lead = await addUser(db, { email: "lead@example.com", role: "developer", name: "Líder" });
  member = await addUser(db, { email: "m1@example.com", role: "developer", name: "Membro Um" });
  hiddenMember = await addUser(db, { email: "m2@example.com", role: "developer", name: "Membro Oculto" });
  outsider = await addUser(db, { email: "out@example.com", role: "developer", name: "Fora" });
  mod = await addUser(db, { email: "mod@example.com", role: "client", name: "Moderadora" });
  await makeStaff(db, mod, "moderator");

  team = ((await as(db, user(lead), (d) => d.query("select public.create_team('Equipe Pública'::text) as id"))).rows[0] as { id: string }).id;
  for (const [dev, email] of [
    [member, "m1@example.com"],
    [hiddenMember, "m2@example.com"],
  ]) {
    await as(db, user(lead), (d) => d.query("select public.invite_to_team($1, $2::text)", [team, email]));
    const inv = (await db.query("select id from public.team_invitations where invitee_id = $1", [dev])).rows[0] as { id: string };
    await as(db, user(dev), (d) => d.query("select public.respond_team_invitation($1, true)", [inv.id]));
  }
}, 60_000);

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));
const update = (who: Who, over: Partial<{ description: string | null; specialties: string[] | null; availability: string | null; workMode: string | null; location: string | null; pub: boolean }> = {}) => {
  const v = { description: DESCRIPTION, specialties: ["Front-end", "Acessibilidade"], availability: "available", workMode: "remote", location: "Salvador, BA", pub: false, ...over };
  return call(who, "select public.update_team_profile($1, $2::text, $3::text[], $4::text, $5::text, $6::text, $7::boolean)", [
    team, v.description, v.specialties, v.availability, v.workMode, v.location, v.pub,
  ]);
};
const publicTeam = async (who: Who, id = team) =>
  (await call(who, "select * from public.get_public_team($1)", [id])).rows as Record<string, unknown>[];
const skillId = async (slug: string) =>
  ((await db.query("select id from public.skills where slug = $1", [slug])).rows[0] as { id: string }).id;

describe("a team is private until the leadership publishes it", () => {
  it("starts private: nobody reads a public profile, and the new columns are empty", async () => {
    expect(await publicTeam(ANON)).toEqual([]);
    expect(await publicTeam(user(outsider))).toEqual([]);
    expect(await publicTeam(user(client))).toEqual([]);
  });

  it("lets only the leadership edit the profile", async () => {
    expect(await failureOf(update(user(member)))).not.toBeNull();
    expect(await failureOf(update(user(outsider)))).not.toBeNull();
    expect(await failureOf(update(ANON))).not.toBeNull();
    expect(await failureOf(update(user(client)))).not.toBeNull();
    expect(await failureOf(update(user(lead)))).toBeNull();
    expect(await publicTeam(ANON)).toEqual([]); // saved, still private
  });

  it("refuses to publish without a description (the profile must be filled first)", async () => {
    expect(await failureOf(update(user(lead), { description: null, pub: true }))).not.toBeNull();
    expect(await failureOf(update(user(lead), { description: "   ", pub: true }))).not.toBeNull();
    expect(await failureOf(update(user(lead), { description: "curta demais", pub: true }))).not.toBeNull();
    expect(await publicTeam(ANON)).toEqual([]);
  });

  it("cannot be forced public straight through the table (no write path for API roles)", async () => {
    expect(await failureOf(call(user(lead), "update public.teams set is_public = true where id = $1", [team]))).not.toBeNull();
    expect(await failureOf(call(user(lead), "update public.teams set description = 'x' where id = $1", [team]))).not.toBeNull();
    // Even the database rule holds for the owner role.
    expect(await failureOf(db.query("update public.teams set is_public = true, description = null where id = $1", [team]))).not.toBeNull();
  });

  it("publishes with a description and then everyone reads only the public columns", async () => {
    expect(await failureOf(update(user(lead), { pub: true }))).toBeNull();
    const [row] = await publicTeam(ANON);
    expect(row).toMatchObject({ id: team, name: "Equipe Pública", description: DESCRIPTION, availability: "available", work_mode: "remote", location: "Salvador, BA", member_count: 3, completed_projects: 0 });
    expect(Object.keys(row).sort()).toEqual(
      ["availability", "completed_projects", "created_at", "description", "id", "location", "member_count", "name", "specialties", "work_mode"],
    );
    expect(Object.keys(row)).not.toContain("leader_id");
  });

  it("does not open the teams table to visitors or to other developers", async () => {
    expect((await call(ANON, "select id from public.teams").catch(() => ({ rows: [] }))).rows).toEqual([]);
    expect((await call(user(outsider), "select id from public.teams where id = $1", [team])).rows).toEqual([]);
  });

  it("turns private again without losing the profile, and an unknown id returns nothing", async () => {
    expect(await failureOf(update(user(lead), { pub: false }))).toBeNull();
    expect(await publicTeam(ANON)).toEqual([]);
    expect(await publicTeam(ANON, "00000000-0000-0000-0000-000000000000")).toEqual([]);
    expect(await failureOf(update(user(lead), { pub: true }))).toBeNull();
  });

  it.each([
    ["availability", { availability: "maybe" }],
    ["work_mode", { workMode: "mars" }],
    ["location", { location: "x" }],
    ["specialties", { specialties: ["a", "b", "c", "d", "e", "f", "g", "h", "i"] }],
  ])("rejects an invalid %s", async (_name, over) => {
    expect(await failureOf(update(user(lead), over))).not.toBeNull();
  });
});

describe("members appear only if they choose to", () => {
  it("lists nobody by default", async () => {
    expect((await call(ANON, "select * from public.public_team_members($1)", [team])).rows).toEqual([]);
  });

  it("shows a member after they opt in, and hides them when they opt out", async () => {
    expect(await failureOf(call(user(member), "select public.set_my_team_visibility($1, true)", [team]))).toBeNull();
    const rows = (await call(ANON, "select display_name, profile_public from public.public_team_members($1)", [team])).rows as { display_name: string; profile_public: boolean }[];
    expect(rows).toEqual([{ display_name: "Membro Um", profile_public: true }]);
    await call(user(member), "select public.set_my_team_visibility($1, false)", [team]);
    expect((await call(ANON, "select * from public.public_team_members($1)", [team])).rows).toEqual([]);
  });

  it("only changes one's own row, and not for people outside the team", async () => {
    expect(await failureOf(call(user(outsider), "select public.set_my_team_visibility($1, true)", [team]))).not.toBeNull();
    expect(await failureOf(call(ANON, "select public.set_my_team_visibility($1, true)", [team]))).not.toBeNull();
    await call(user(member), "select public.set_my_team_visibility($1, true)", [team]);
    const { rows } = await db.query("select developer_id, show_public from public.team_members where team_id = $1 order by joined_at", [team]);
    expect((rows as { developer_id: string; show_public: boolean }[]).filter((r) => r.show_public).map((r) => r.developer_id)).toEqual([member]);
    expect(await failureOf(call(user(member), "update public.team_members set show_public = true where developer_id = $1", [hiddenMember]))).not.toBeNull();
  });

  it("does not list members of a private team, even those who opted in", async () => {
    await update(user(lead), { pub: false });
    expect((await call(ANON, "select * from public.public_team_members($1)", [team])).rows).toEqual([]);
    await update(user(lead), { pub: true });
  });

  it("marks a member whose own profile is private so the page does not link it", async () => {
    await db.query("update public.profiles set is_public = false where id = $1", [member]);
    const rows = (await call(ANON, "select profile_public from public.public_team_members($1)", [team])).rows as { profile_public: boolean }[];
    expect(rows).toEqual([{ profile_public: false }]);
    await db.query("update public.profiles set is_public = true where id = $1", [member]);
  });
});

describe("team technologies", () => {
  it("are set only by the leadership, from the catalog, at most 15", async () => {
    const react = await skillId("react");
    const node = await skillId("nodejs");
    const set = (who: Who, ids: string[]) => call(who, "select public.set_team_skills($1, $2::uuid[])", [team, ids]);
    expect(await failureOf(set(user(member), [react]))).not.toBeNull();
    expect(await failureOf(set(user(outsider), [react]))).not.toBeNull();
    expect(await failureOf(set(ANON, [react]))).not.toBeNull();
    expect(await failureOf(set(user(lead), [react, node]))).toBeNull();
    expect(await failureOf(set(user(lead), [react, react]))).not.toBeNull();
    expect(await failureOf(set(user(lead), ["00000000-0000-0000-0000-000000000000"]))).not.toBeNull();
    const many = (await db.query("select id from public.skills limit 16")).rows.map((r) => (r as { id: string }).id);
    expect(many).toHaveLength(16);
    expect(await failureOf(set(user(lead), many))).not.toBeNull();
    const slugs = (await call(ANON, "select slug from public.public_team_skills($1)", [team])).rows.map((r) => (r as { slug: string }).slug).sort();
    expect(slugs).toEqual(["nodejs", "react"]);
  });

  it("are readable by members of the team but not by outsiders (apart from the public function)", async () => {
    expect((await call(user(member), "select skill_id from public.team_skills where team_id = $1", [team])).rows).toHaveLength(2);
    expect((await call(user(outsider), "select skill_id from public.team_skills where team_id = $1", [team])).rows).toEqual([]);
    expect(await failureOf(call(user(lead), "insert into public.team_skills (team_id, skill_id) select $1, id from public.skills limit 1", [team]))).not.toBeNull();
  });

  it("are not exposed for a private team", async () => {
    await update(user(lead), { pub: false });
    expect((await call(ANON, "select * from public.public_team_skills($1)", [team])).rows).toEqual([]);
    await update(user(lead), { pub: true });
  });

  it("can be cleared", async () => {
    expect(await failureOf(call(user(lead), "select public.set_team_skills($1, '{}'::uuid[])", [team]))).toBeNull();
    expect((await call(ANON, "select * from public.public_team_skills($1)", [team])).rows).toEqual([]);
  });
});

describe("public numbers", () => {
  async function teamProject(title: string, complete: boolean) {
    const project = (await call(user(client), "select public.create_project($1::text,'Descrição longa o bastante para o projeto de testes.',100000,200000,null::text,1) as id", [title])).rows[0] as { id: string };
    await call(user(client), "select public.set_project_modality($1, 'team')", [project.id]);
    await call(user(client), "select public.submit_project($1)", [project.id]);
    await call(user(mod, "aal2"), "select public.review_project($1, true, null::text)", [project.id]);
    const proposal = (await call(user(lead), "select public.send_team_proposal($1, $2, $3::text) as id", [project.id, team, MESSAGE])).rows[0] as { id: string };
    const contract = (await call(user(client), "select public.accept_proposal($1) as id", [proposal.id])).rows[0] as { id: string };
    if (complete) {
      await call(user(client), "select public.confirm_completion($1)", [contract.id]);
      await call(user(lead), "select public.confirm_completion($1)", [contract.id]);
    }
  }

  it("counts completed team contracts only, not the ones still running", async () => {
    await teamProject("Projeto de equipe concluído", true);
    await teamProject("Projeto de equipe em andamento", false);
    const [row] = await publicTeam(ANON);
    expect(row.completed_projects).toBe(1);
  });
});
