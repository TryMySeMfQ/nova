// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, makeStaff, newDb, user } from "./harness";

let db: Db;
let client: string;
let lead: string;
let m1: string;
let m2: string;
let outsider: string;
let mod: string;

type Who = Parameters<typeof as>[1];
const MESSAGE = "Somos uma equipe com experiência e entregamos em três semanas.";

beforeAll(async () => {
  db = await newDb();
  client = await addUser(db, { email: "client@example.com", role: "client", name: "Contratante" });
  lead = await addUser(db, { email: "lead@example.com", role: "developer", name: "Líder" });
  m1 = await addUser(db, { email: "m1@example.com", role: "developer", name: "Membro Um" });
  m2 = await addUser(db, { email: "m2@example.com", role: "developer", name: "Membro Dois" });
  outsider = await addUser(db, { email: "out@example.com", role: "developer", name: "Fora" });
  mod = await addUser(db, { email: "mod@example.com", role: "client", name: "Moderadora" });
  await makeStaff(db, mod, "moderator");
}, 60_000);

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));
const val = async <T>(who: Who, sql: string, params: unknown[] = []) =>
  (await call(who, sql, params)).rows[0] as T;

const createTeam = async (leader = lead, name = "Equipe Alfa") =>
  (await val<{ id: string }>(user(leader), "select public.create_team($1::text) as id", [name])).id;
const invite = (who: Who, team: string, email: string) =>
  call(who, "select public.invite_to_team($1, $2::text)", [team, email]);
const invitationsFor = async (dev: string) =>
  (await db.query<{ id: string; status: string }>("select id, status from public.team_invitations where invitee_id = $1 order by created_at desc", [dev])).rows;
const membersOf = async (team: string) =>
  (await db.query<{ developer_id: string }>("select developer_id from public.team_members where team_id = $1", [team])).rows.map((r) => r.developer_id);

async function teamWith(members: string[]) {
  const team = await createTeam(lead, `Equipe ${Math.random().toString(36).slice(2, 7)}`);
  for (const m of members) {
    const email = (await db.query<{ email: string }>("select email from auth.users where id = $1", [m])).rows[0].email;
    await invite(user(lead), team, email);
    const inv = (await invitationsFor(m))[0];
    await call(user(m), "select public.respond_team_invitation($1, true)", [inv.id]);
  }
  return team;
}

async function publishedTeamProject(slots = 1) {
  const id = (await val<{ id: string }>(user(client),
    "select public.create_project('Plataforma para equipes','Precisamos de uma equipe para construir uma plataforma completa.',500000,900000,null::text,$1::int) as id", [slots])).id;
  await call(user(client), "select public.set_project_modality($1, 'team')", [id]);
  await call(user(client), "select public.submit_project($1)", [id]);
  await call(user(mod, "aal2"), "select public.review_project($1, true, null::text)", [id]);
  return id;
}

describe("teams and invitations", () => {
  it("a developer creates a team and becomes its leader and first member", async () => {
    const team = await createTeam();
    expect(await membersOf(team)).toEqual([lead]);
    expect((await db.query<{ leader_id: string }>("select leader_id from public.teams where id = $1", [team])).rows[0].leader_id).toBe(lead);
  });
  it("a client cannot create a team", async () => {
    expect((await failureOf(call(user(client), "select public.create_team('Equipe X')")))?.code).toBe("42501");
  });
  it("the leader invites by e-mail and the invitee accepts", async () => {
    const team = await createTeam();
    await invite(user(lead), team, "M1@Example.com");
    const [inv] = await invitationsFor(m1);
    expect(inv.status).toBe("pending");
    await call(user(m1), "select public.respond_team_invitation($1, true)", [inv.id]);
    expect(await membersOf(team)).toContain(m1);
  });
  it("declining does not add the member", async () => {
    const team = await createTeam();
    await invite(user(lead), team, "m2@example.com");
    const [inv] = await invitationsFor(m2);
    await call(user(m2), "select public.respond_team_invitation($1, false)", [inv.id]);
    expect(await membersOf(team)).not.toContain(m2);
  });
  it("does not reveal whether an e-mail has an account", async () => {
    const team = await createTeam();
    expect(await failureOf(invite(user(lead), team, "ninguem@example.com"))).toBeNull();
    expect(await failureOf(invite(user(lead), team, "client@example.com"))).toBeNull(); // not a developer
    expect(await invitationsFor(client)).toHaveLength(0);
  });
  it("only the leader invites", async () => {
    const team = await teamWith([m1]);
    expect((await failureOf(invite(user(m1), team, "out@example.com")))?.code).toBe("P0002");
    expect((await failureOf(invite(user(outsider), team, "m2@example.com")))?.code).toBe("P0002");
  });
  it("only the invitee answers, and only once", async () => {
    const team = await createTeam();
    await invite(user(lead), team, "m1@example.com");
    const [inv] = await invitationsFor(m1);
    expect((await failureOf(call(user(outsider), "select public.respond_team_invitation($1, true)", [inv.id])))?.code).toBe("P0002");
    await call(user(m1), "select public.respond_team_invitation($1, false)", [inv.id]);
    expect((await failureOf(call(user(m1), "select public.respond_team_invitation($1, true)", [inv.id])))?.code).toBe("55000");
  });
  it("an expired invitation cannot be accepted and does not block a new one (D-45)", async () => {
    const team = await createTeam();
    await invite(user(lead), team, "m1@example.com");
    const [inv] = await invitationsFor(m1);
    await db.query("update public.team_invitations set expires_at = now() - interval '1 minute' where id = $1", [inv.id]);
    expect((await failureOf(call(user(m1), "select public.respond_team_invitation($1, true)", [inv.id])))?.code).toBe("55000");
    expect(await failureOf(invite(user(lead), team, "m1@example.com"))).toBeNull();
    expect((await invitationsFor(m1)).filter((i) => i.status === "pending")).toHaveLength(1);
  });
  it("the leader can cancel a pending invitation", async () => {
    const team = await createTeam();
    await invite(user(lead), team, "m1@example.com");
    const [inv] = await invitationsFor(m1);
    await call(user(lead), "select public.cancel_team_invitation($1)", [inv.id]);
    expect((await failureOf(call(user(m1), "select public.respond_team_invitation($1, true)", [inv.id])))?.code).toBe("55000");
  });
  it("a team has at most 10 members (D-44)", async () => {
    const team = await createTeam();
    for (let i = 0; i < 9; i++) {
      const dev = await addUser(db, { email: `bulk${i}-${Date.now()}@example.com`, role: "developer" });
      const email = (await db.query<{ email: string }>("select email from auth.users where id = $1", [dev])).rows[0].email;
      await invite(user(lead), team, email);
      await call(user(dev), "select public.respond_team_invitation($1, true)", [(await invitationsFor(dev))[0].id]);
    }
    expect(await membersOf(team)).toHaveLength(10);
    expect((await failureOf(invite(user(lead), team, "out@example.com")))?.code).toBe("55000");
  });
  it("members leave; the leader removes members but cannot be removed", async () => {
    const team = await teamWith([m1, m2]);
    await call(user(m1), "select public.remove_team_member($1, $2)", [team, m1]);
    expect(await membersOf(team)).not.toContain(m1);
    await call(user(lead), "select public.remove_team_member($1, $2)", [team, m2]);
    expect(await membersOf(team)).toEqual([lead]);
    expect((await failureOf(call(user(lead), "select public.remove_team_member($1, $2)", [team, lead])))?.code).toBe("55000");
  });
  it("a member cannot remove someone else", async () => {
    const team = await teamWith([m1, m2]);
    expect((await failureOf(call(user(m1), "select public.remove_team_member($1, $2)", [team, m2])))?.code).toBe("42501");
  });
});

describe("who sees teams (RLS)", () => {
  it("members see the team and the roster; outsiders and staff do not", async () => {
    const team = await teamWith([m1]);
    const rows = async (who: Who) => (await call(who, "select 1 from public.team_members where team_id = $1", [team])).rows.length;
    expect(await rows(user(lead))).toBe(2);
    expect(await rows(user(m1))).toBe(2);
    expect(await rows(user(outsider))).toBe(0);
    expect(await rows(user(mod, "aal2"))).toBe(0);
    expect((await call(user(outsider), "select 1 from public.teams where id = $1", [team])).rows).toHaveLength(0);
  });
  it("an invitee sees the team and the leader name only while the invitation is open", async () => {
    const team = await createTeam();
    await invite(user(lead), team, "out@example.com");
    expect((await call(user(outsider), "select 1 from public.teams where id = $1", [team])).rows).toHaveLength(1);
    await call(user(lead), "select public.cancel_team_invitation($1)", [(await invitationsFor(outsider))[0].id]);
    expect((await call(user(outsider), "select 1 from public.teams where id = $1", [team])).rows).toHaveLength(0);
  });
  it("nobody writes the tables directly", async () => {
    const team = await createTeam();
    for (const who of [user(lead), user(outsider)]) {
      expect((await failureOf(call(who, "insert into public.team_members (team_id, developer_id) values ($1, $2)", [team, outsider])))?.code).toBe("42501");
      expect((await failureOf(call(who, "update public.teams set name = 'Hack' where id = $1", [team])))?.code).toBe("42501");
    }
  });
});

describe("team projects, proposals and contracts", () => {
  it("only the owner sets the modality, and only before publishing", async () => {
    const project = await publishedTeamProject();
    expect((await failureOf(call(user(client), "select public.set_project_modality($1, 'individual')", [project])))?.code).toBe("55000");
    expect((await failureOf(call(user(lead), "select public.set_project_modality($1, 'team')", [project])))?.code).toBe("42501");
  });
  it("individual and team proposals go only to the matching modality (D-46)", async () => {
    const team = await teamWith([m1]);
    const teamProject = await publishedTeamProject();
    expect((await failureOf(call(user(lead), "select public.send_proposal($1, $2::text)", [teamProject, MESSAGE])))?.code).toBe("55000");

    const individual = (await val<{ id: string }>(user(client),
      "select public.create_project('Projeto individual','Descrição suficiente para um projeto individual simples.',100000,200000,null::text,1) as id")).id;
    await call(user(client), "select public.submit_project($1)", [individual]);
    await call(user(mod, "aal2"), "select public.review_project($1, true, null::text)", [individual]);
    expect((await failureOf(call(user(lead), "select public.send_team_proposal($1, $2, $3::text)", [individual, team, MESSAGE])))?.code).toBe("55000");
  });
  it("only the leader proposes for the team", async () => {
    const team = await teamWith([m1]);
    const project = await publishedTeamProject();
    expect((await failureOf(call(user(m1), "select public.send_team_proposal($1, $2, $3::text)", [project, team, MESSAGE])))?.code).toBe("42501");
    expect((await failureOf(call(user(outsider), "select public.send_team_proposal($1, $2, $3::text)", [project, team, MESSAGE])))?.code).toBe("42501");
    expect(await failureOf(call(user(lead), "select public.send_team_proposal($1, $2, $3::text)", [project, team, MESSAGE]))).toBeNull();
    expect((await failureOf(call(user(lead), "select public.send_team_proposal($1, $2, $3::text)", [project, team, MESSAGE])))?.code).toBe("23505");
  });
  it("team members read the team proposal; outsiders do not", async () => {
    const team = await teamWith([m1]);
    const project = await publishedTeamProject();
    const id = (await val<{ id: string }>(user(lead), "select public.send_team_proposal($1, $2, $3::text) as id", [project, team, MESSAGE])).id;
    expect((await call(user(m1), "select 1 from public.proposals where id = $1", [id])).rows).toHaveLength(1);
    expect((await call(user(outsider), "select 1 from public.proposals where id = $1", [id])).rows).toHaveLength(0);
    expect((await call(user(client), "select 1 from public.teams where id = $1", [team])).rows).toHaveLength(1);
  });
  it("accepting hires the whole team; later roster changes do not alter the contract (D-48)", async () => {
    const team = await teamWith([m1, m2]);
    const project = await publishedTeamProject();
    const proposal = (await val<{ id: string }>(user(lead), "select public.send_team_proposal($1, $2, $3::text) as id", [project, team, MESSAGE])).id;
    const contract = (await val<{ id: string }>(user(client), "select public.accept_proposal($1) as id", [proposal])).id;

    const participants = async () =>
      (await db.query<{ developer_id: string; kind: string }>("select developer_id, kind from public.contract_participants where contract_id = $1", [contract])).rows;
    expect((await participants()).map((p) => p.developer_id).sort()).toEqual([lead, m1, m2].sort());
    expect((await participants()).every((p) => p.kind === "team_member")).toBe(true);
    const snapshot = (await db.query<{ terms_snapshot: { team_name: string } }>("select terms_snapshot from public.contracts where id = $1", [contract])).rows[0];
    expect(snapshot.terms_snapshot.team_name).toBeTruthy();

    await call(user(lead), "select public.remove_team_member($1, $2)", [team, m2]);
    expect(await participants()).toHaveLength(3);

    // every member reads the contract
    for (const dev of [lead, m1, m2]) {
      expect((await call(user(dev), "select 1 from public.contracts where id = $1", [contract])).rows).toHaveLength(1);
    }
    expect((await call(user(outsider), "select 1 from public.contracts where id = $1", [contract])).rows).toHaveLength(0);
  });
  it("only the leader confirms or cancels on the team side", async () => {
    const team = await teamWith([m1]);
    const project = await publishedTeamProject();
    const proposal = (await val<{ id: string }>(user(lead), "select public.send_team_proposal($1, $2, $3::text) as id", [project, team, MESSAGE])).id;
    const contract = (await val<{ id: string }>(user(client), "select public.accept_proposal($1) as id", [proposal])).id;

    expect((await failureOf(call(user(m1), "select public.confirm_completion($1)", [contract])))?.code).toBe("P0002");
    expect((await failureOf(call(user(m1), "select public.cancel_contract($1, $2::text)", [contract, "Quero cancelar isto agora."])))?.code).toBe("P0002");

    await call(user(client), "select public.confirm_completion($1)", [contract]);
    const done = await val<{ s: string }>(user(lead), "select public.confirm_completion($1) as s", [contract]);
    expect(done.s).toBe("completed");
  });
});
