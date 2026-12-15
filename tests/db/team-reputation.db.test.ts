// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, makeStaff, newDb, user } from "./harness";

// Team reputation (issue #13, D-110): derived from the reviews of COMPLETED TEAM contracts.
let db: Db;
let client: string;
let lead: string;
let m1: string;
let m2: string;
let lead2: string;
let outsider: string;
let mod: string;

type Who = Parameters<typeof as>[1];
const ANON: Who = { role: "anon" };
const MESSAGE = "Somos uma equipe com experiência e entregamos em três semanas.";
const DESCRIPTION = "Equipe de desenvolvimento web focada em acessibilidade.";

beforeAll(async () => {
  db = await newDb();
  client = await addUser(db, { email: "client@example.com", role: "client", name: "Contratante" });
  lead = await addUser(db, { email: "lead@example.com", role: "developer", name: "Líder" });
  m1 = await addUser(db, { email: "m1@example.com", role: "developer", name: "Membro Um" });
  m2 = await addUser(db, { email: "m2@example.com", role: "developer", name: "Membro Dois" });
  lead2 = await addUser(db, { email: "lead2@example.com", role: "developer", name: "Outra Liderança" });
  outsider = await addUser(db, { email: "out@example.com", role: "developer", name: "Fora" });
  mod = await addUser(db, { email: "mod@example.com", role: "client", name: "Moderadora" });
  await makeStaff(db, mod, "moderator");
}, 60_000);

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));
const val = async <T>(who: Who, sql: string, params: unknown[] = []) => (await call(who, sql, params)).rows[0] as T;

async function teamWith(members: string[], leader = lead, isPublic = true) {
  const team = (await val<{ id: string }>(user(leader), "select public.create_team($1::text) as id", [`Equipe ${Math.random().toString(36).slice(2, 7)}`])).id;
  for (const m of members) {
    const email = (await db.query<{ email: string }>("select email from auth.users where id = $1", [m])).rows[0].email;
    await call(user(leader), "select public.invite_to_team($1, $2::text)", [team, email]);
    const inv = (await db.query<{ id: string }>("select id from public.team_invitations where invitee_id = $1 and team_id = $2 and status = 'pending'", [m, team])).rows[0];
    await call(user(m), "select public.respond_team_invitation($1, true)", [inv.id]);
  }
  if (isPublic) {
    await call(user(leader), "select public.update_team_profile($1, $2::text, null::text[], null::text, null::text, null::text, true)", [team, DESCRIPTION]);
  }
  return team;
}

async function publishedProject(modality: "individual" | "team") {
  const id = (
    await val<{ id: string }>(user(client),
      "select public.create_project('Plataforma para equipes','Precisamos de gente para construir uma plataforma completa.',500000,900000,null::text,1::int) as id")
  ).id;
  if (modality === "team") await call(user(client), "select public.set_project_modality($1, 'team')", [id]);
  await call(user(client), "select public.submit_project($1)", [id]);
  await call(user(mod, "aal2"), "select public.review_project($1, true, null::text)", [id]);
  return id;
}

/** A COMPLETED contract won by the team, ready to be reviewed. */
async function completedTeamContract(team: string, leader = lead) {
  const project = await publishedProject("team");
  const proposal = (await val<{ id: string }>(user(leader), "select public.send_team_proposal($1, $2, $3::text) as id", [project, team, MESSAGE])).id;
  const contract = (await val<{ id: string }>(user(client), "select public.accept_proposal($1) as id", [proposal])).id;
  await call(user(client), "select public.confirm_completion($1)", [contract]);
  await call(user(leader), "select public.confirm_completion($1)", [contract]);
  return contract;
}

/** The review window already ended, so every review of the contract is published (D-59). */
const closeWindow = (contract: string) =>
  db.query("update public.contracts set completed_at = now() - interval '15 days' where id = $1", [contract]);

const rate = (who: string, contract: string, reviewee: string, rating: number) =>
  call(user(who), "select public.submit_review($1, $2, $3::int, null::text)", [contract, reviewee, rating]);

const ratingOf = async (who: Who, team: string) => {
  const row = await val<{ average: string | null; total: number }>(who, "select average, total from public.team_rating($1)", [team]);
  return { average: row.average === null ? null : Number(row.average), total: row.total };
};

describe("team rating", () => {
  it("a team with no reviews has no grade, not a zero", async () => {
    const team = await teamWith([m1]);
    expect(await ratingOf(ANON, team)).toEqual({ average: null, total: 0 });
    await completedTeamContract(team); // completed but not reviewed
    expect(await ratingOf(ANON, team)).toEqual({ average: null, total: 0 });
  });

  it("is the simple average of what the contractor gave each developer hired", async () => {
    const team = await teamWith([m1, m2]);
    const contract = await completedTeamContract(team);
    await rate(client, contract, lead, 5);
    await rate(client, contract, m1, 4);
    await rate(client, contract, m2, 3);
    await closeWindow(contract);
    expect(await ratingOf(ANON, team)).toEqual({ average: 4, total: 3 });
  });

  it("rounds to one decimal and adds up several projects", async () => {
    const team = await teamWith([m1]);
    const first = await completedTeamContract(team);
    await rate(client, first, lead, 5);
    await rate(client, first, m1, 5);
    const second = await completedTeamContract(team);
    await rate(client, second, lead, 4);
    await closeWindow(first);
    await closeWindow(second);
    expect(await ratingOf(ANON, team)).toEqual({ average: 4.7, total: 3 });
  });

  it("only counts published reviews (D-59)", async () => {
    const team = await teamWith([m1]);
    const contract = await completedTeamContract(team);
    await rate(client, contract, lead, 2);
    // still inside the window and the developer did not review back: private to its author
    expect(await ratingOf(ANON, team)).toEqual({ average: null, total: 0 });
    // the developer reviews the contractor back: both become published
    await rate(lead, contract, client, 5);
    expect(await ratingOf(ANON, team)).toEqual({ average: 2, total: 1 });
  });

  it("does not count what a developer gave the contractor", async () => {
    const team = await teamWith([m1]);
    const contract = await completedTeamContract(team);
    await rate(client, contract, lead, 3);
    await rate(lead, contract, client, 5);
    await rate(m1, contract, client, 5);
    await closeWindow(contract);
    expect(await ratingOf(ANON, team)).toEqual({ average: 3, total: 1 });
  });

  it("does not count an individual contract of a member (D-57 keeps that reputation individual)", async () => {
    const team = await teamWith([m1]);
    const project = await publishedProject("individual");
    const proposal = (await val<{ id: string }>(user(m1), "select public.send_proposal($1, $2::text) as id", [project, MESSAGE])).id;
    const contract = (await val<{ id: string }>(user(client), "select public.accept_proposal($1) as id", [proposal])).id;
    await call(user(client), "select public.confirm_completion($1)", [contract]);
    await call(user(m1), "select public.confirm_completion($1)", [contract]);
    await rate(client, contract, m1, 1);
    await closeWindow(contract);
    expect(await ratingOf(ANON, team)).toEqual({ average: null, total: 0 });
  });

  it("does not mix teams", async () => {
    const a = await teamWith([m1]);
    const b = await teamWith([], lead2);
    const contractA = await completedTeamContract(a);
    const contractB = await completedTeamContract(b, lead2);
    await rate(client, contractA, lead, 5);
    await rate(client, contractB, lead2, 1);
    await closeWindow(contractA);
    await closeWindow(contractB);
    expect(await ratingOf(ANON, a)).toEqual({ average: 5, total: 1 });
    expect(await ratingOf(ANON, b)).toEqual({ average: 1, total: 1 });
  });

  it("a review hidden by the moderation leaves the grade", async () => {
    const team = await teamWith([m1]);
    const contract = await completedTeamContract(team);
    await rate(client, contract, lead, 5);
    await rate(client, contract, m1, 1);
    await closeWindow(contract);
    expect(await ratingOf(ANON, team)).toEqual({ average: 3, total: 2 });
    await db.query("update public.reviews set hidden_at = now() where contract_id = $1 and reviewee_id = $2", [contract, m1]);
    expect(await ratingOf(ANON, team)).toEqual({ average: 5, total: 1 });
  });

  it("a member who left still counts: the review belongs to the team's contract (D-48)", async () => {
    const team = await teamWith([m1]);
    const contract = await completedTeamContract(team);
    await rate(client, contract, m1, 4);
    await closeWindow(contract);
    await call(user(m1), "select public.remove_team_member($1, $2)", [team, m1]);
    expect(await ratingOf(ANON, team)).toEqual({ average: 4, total: 1 });
  });
});

describe("who sees the team rating (D-86)", () => {
  async function reviewedTeam(isPublic: boolean) {
    const team = await teamWith([m1], lead, isPublic);
    const contract = await completedTeamContract(team);
    await rate(client, contract, lead, 5);
    await closeWindow(contract);
    return team;
  }

  it("a private team shows it to its members only", async () => {
    const team = await reviewedTeam(false);
    const empty = { average: null, total: 0 };
    expect(await ratingOf(ANON, team)).toEqual(empty);
    expect(await ratingOf(user(outsider), team)).toEqual(empty);
    expect(await ratingOf(user(client), team)).toEqual(empty);
    expect(await ratingOf(user(lead), team)).toEqual({ average: 5, total: 1 });
    expect(await ratingOf(user(m1), team)).toEqual({ average: 5, total: 1 });
  });

  it("a public team shows it to everyone, including visitors", async () => {
    const team = await reviewedTeam(true);
    for (const who of [ANON, user(outsider), user(client), user(m1)]) {
      expect(await ratingOf(who, team)).toEqual({ average: 5, total: 1 });
    }
  });

  it("an unknown team looks the same as a team without reviews", async () => {
    expect(await ratingOf(ANON, "00000000-0000-4000-8000-0000000000aa")).toEqual({ average: null, total: 0 });
  });

  it("only the aggregate leaves the function: two columns, no reviewer, comment or id", async () => {
    const team = await reviewedTeam(true);
    const result = await call(ANON, "select * from public.team_rating($1)", [team]);
    expect(result.fields.map((f) => f.name).sort()).toEqual(["average", "total"]);
  });
});
