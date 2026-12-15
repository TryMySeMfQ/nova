// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, makeStaff, newDb, user } from "./harness";

// Team leadership transfer (issue #10, D-109).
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
const val = async <T>(who: Who, sql: string, params: unknown[] = []) => (await call(who, sql, params)).rows[0] as T;

const leaderOf = async (team: string) =>
  (await db.query<{ leader_id: string }>("select leader_id from public.teams where id = $1", [team])).rows[0].leader_id;

async function teamWith(members: string[], leader = lead) {
  const team = (await val<{ id: string }>(user(leader), "select public.create_team($1::text) as id", [`Equipe ${Math.random().toString(36).slice(2, 7)}`])).id;
  for (const m of members) {
    const email = (await db.query<{ email: string }>("select email from auth.users where id = $1", [m])).rows[0].email;
    await call(user(leader), "select public.invite_to_team($1, $2::text)", [team, email]);
    const inv = (await db.query<{ id: string }>("select id from public.team_invitations where invitee_id = $1 and team_id = $2 and status = 'pending'", [m, team])).rows[0];
    await call(user(m), "select public.respond_team_invitation($1, true)", [inv.id]);
  }
  return team;
}

const request = (who: Who, team: string, to: string | null) =>
  val<{ id: string }>(who, "select public.request_team_leadership_transfer($1, $2) as id", [team, to]);
const respond = (who: Who, id: string, accept: boolean) =>
  call(who, "select public.respond_team_leadership_transfer($1, $2)", [id, accept]);
const transfersOf = async (team: string) =>
  (await db.query<{ id: string; status: string; to_id: string }>("select id, status, to_id from public.team_leadership_transfers where team_id = $1 order by created_at", [team])).rows;

/** Hires the team on a new team project; returns the active contract. */
async function hire(team: string) {
  const project = (
    await val<{ id: string }>(user(client),
      "select public.create_project('Plataforma para equipes','Precisamos de uma equipe para construir uma plataforma completa.',500000,900000,null::text,1::int) as id")
  ).id;
  await call(user(client), "select public.set_project_modality($1, 'team')", [project]);
  await call(user(client), "select public.submit_project($1)", [project]);
  await call(user(mod, "aal2"), "select public.review_project($1, true, null::text)", [project]);
  const proposal = (await val<{ id: string }>(user(lead), "select public.send_team_proposal($1, $2, $3::text) as id", [project, team, MESSAGE])).id;
  return (await val<{ id: string }>(user(client), "select public.accept_proposal($1) as id", [proposal])).id;
}

describe("requesting a transfer", () => {
  it("only the leader asks, and only for a current member", async () => {
    const team = await teamWith([m1]);
    expect((await failureOf(request(user(m1), team, lead)))?.code).toBe("42501");
    expect((await failureOf(request(user(outsider), team, m1)))?.code).toBe("P0002");
    expect((await failureOf(request(user(client), team, m1)))?.code).toBe("42501");
    expect(await failureOf(request(user(lead), team, m1))).toBeNull();
    expect(await transfersOf(team)).toHaveLength(1);
  });
  it("the target must be another current member of the team", async () => {
    const team = await teamWith([m1]);
    for (const target of [lead, outsider, null]) {
      const failure = await failureOf(request(user(lead), team, target));
      expect(failure?.code).toBe("55000");
      expect(failure?.message).toContain("invalid_target");
    }
    expect(await transfersOf(team)).toHaveLength(0);
  });
  it("a new request replaces the previous pending one", async () => {
    const team = await teamWith([m1, m2]);
    await request(user(lead), team, m1);
    await request(user(lead), team, m2);
    expect((await transfersOf(team)).map((t) => t.status)).toEqual(["cancelled", "pending"]);
  });
  it("is audited and notifies the target", async () => {
    const team = await teamWith([m1]);
    await request(user(lead), team, m1);
    const audit = await db.query("select actor_id from public.audit_log where action = 'team.leadership_transfer_request' and target_id = $1", [team]);
    expect(audit.rows).toEqual([{ actor_id: lead }]);
    const notes = await db.query("select 1 from public.notifications where user_id = $1 and kind = 'team_leadership_transfer'", [m1]);
    expect(notes.rows.length).toBeGreaterThan(0);
  });
});

describe("answering a transfer", () => {
  it("accepting makes the target the leader and is audited (D-109)", async () => {
    const team = await teamWith([m1]);
    const { id } = await request(user(lead), team, m1);
    expect(await leaderOf(team)).toBe(lead); // nothing changes before the answer
    await respond(user(m1), id, true);
    expect(await leaderOf(team)).toBe(m1);
    expect((await transfersOf(team))[0].status).toBe("accepted");
    const audit = await db.query<{ details: { from: string; to: string } }>("select details from public.audit_log where action = 'team.leadership_transfer' and target_id = $1", [team]);
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0].details).toEqual({ from: lead, to: m1 });
    // the former leader stays a regular member
    const members = (await db.query<{ developer_id: string }>("select developer_id from public.team_members where team_id = $1", [team])).rows.map((r) => r.developer_id);
    expect(members.sort()).toEqual([lead, m1].sort());
    // and is told about it
    const notes = await db.query("select 1 from public.notifications where user_id = $1 and title = 'Liderança transferida'", [lead]);
    expect(notes.rows).toHaveLength(1);
  });
  it("declining keeps the leader", async () => {
    const team = await teamWith([m1]);
    const { id } = await request(user(lead), team, m1);
    await respond(user(m1), id, false);
    expect(await leaderOf(team)).toBe(lead);
    expect((await transfersOf(team))[0].status).toBe("declined");
  });
  it("only the target answers, and only once", async () => {
    const team = await teamWith([m1, m2]);
    const { id } = await request(user(lead), team, m1);
    for (const who of [lead, m2, outsider]) {
      expect((await failureOf(respond(user(who), id, true)))?.code).toBe("P0002");
    }
    await respond(user(m1), id, true);
    expect((await failureOf(respond(user(m1), id, true)))?.code).toBe("55000");
  });
  it("an expired request cannot be accepted and does not block a new one", async () => {
    const team = await teamWith([m1, m2]);
    const { id } = await request(user(lead), team, m1);
    await db.query("update public.team_leadership_transfers set expires_at = now() - interval '1 minute' where id = $1", [id]);
    expect((await failureOf(respond(user(m1), id, true)))?.code).toBe("55000");
    expect(await failureOf(request(user(lead), team, m2))).toBeNull();
    expect(await leaderOf(team)).toBe(lead);
  });
  it("cannot be accepted by someone who left the team in the meantime", async () => {
    const team = await teamWith([m1]);
    const { id } = await request(user(lead), team, m1);
    await call(user(m1), "select public.remove_team_member($1, $2)", [team, m1]);
    expect((await failureOf(respond(user(m1), id, true)))?.code).toBe("55000");
    expect(await leaderOf(team)).toBe(lead);
  });
  it("a client cannot answer", async () => {
    const team = await teamWith([m1]);
    const { id } = await request(user(lead), team, m1);
    expect((await failureOf(respond(user(client), id, true)))?.code).toBe("42501");
  });
});

describe("cancelling a transfer", () => {
  it("the leader withdraws a pending request; members and outsiders cannot", async () => {
    const team = await teamWith([m1]);
    const { id } = await request(user(lead), team, m1);
    for (const who of [m1, outsider]) {
      expect((await failureOf(call(user(who), "select public.cancel_team_leadership_transfer($1)", [id])))?.code).toBe("P0002");
    }
    await call(user(lead), "select public.cancel_team_leadership_transfer($1)", [id]);
    expect((await transfersOf(team))[0].status).toBe("cancelled");
    expect((await failureOf(respond(user(m1), id, true)))?.code).toBe("55000");
    expect((await failureOf(call(user(lead), "select public.cancel_team_leadership_transfer($1)", [id])))?.code).toBe("55000");
  });
});

describe("what changes with the new leader", () => {
  it("leader powers move: invite, propose and edit the profile", async () => {
    const team = await teamWith([m1]);
    const { id } = await request(user(lead), team, m1);
    await respond(user(m1), id, true);

    expect((await failureOf(call(user(lead), "select public.invite_to_team($1, $2::text)", [team, "out@example.com"])))?.code).toBe("P0002");
    expect(await failureOf(call(user(m1), "select public.invite_to_team($1, $2::text)", [team, "out@example.com"]))).toBeNull();
    expect((await failureOf(call(user(lead), "select public.update_team_profile($1, null, null, null, null, null, false)", [team])))?.code).toBe("42501");
    expect(await failureOf(call(user(m1), "select public.update_team_profile($1, null, null, null, null, null, false)", [team]))).toBeNull();
    // the former leader is now a regular member: leaves on their own, and cannot remove others
    expect((await failureOf(call(user(lead), "select public.remove_team_member($1, $2)", [team, m1])))?.code).toBe("55000");
    expect(await failureOf(call(user(lead), "select public.remove_team_member($1, $2)", [team, lead]))).toBeNull();
  });

  it("an active team contract follows the new leader; the snapshot and roster stay (D-48)", async () => {
    const team = await teamWith([m1, m2]);
    const contract = await hire(team);
    const roster = async () =>
      (await db.query<{ developer_id: string }>("select developer_id from public.contract_participants where contract_id = $1", [contract])).rows.map((r) => r.developer_id).sort();
    const snapshotBefore = (await db.query("select terms_snapshot from public.contracts where id = $1", [contract])).rows[0];
    const rosterBefore = await roster();

    const { id } = await request(user(lead), team, m1);
    await respond(user(m1), id, true);

    expect(await roster()).toEqual(rosterBefore);
    expect((await db.query("select terms_snapshot from public.contracts where id = $1", [contract])).rows[0]).toEqual(snapshotBefore);

    // the former leader no longer acts for the team; the new one does
    expect((await failureOf(call(user(lead), "select public.confirm_completion($1)", [contract])))?.code).toBe("P0002");
    expect((await failureOf(call(user(lead), "select public.cancel_contract($1, $2::text)", [contract, "Quero cancelar isto agora."])))?.code).toBe("P0002");
    // but still reads it, as any member of the contract
    expect((await call(user(lead), "select 1 from public.contracts where id = $1", [contract])).rows).toHaveLength(1);
    expect((await failureOf(call(user(m2), "select public.confirm_completion($1)", [contract])))?.code).toBe("P0002");

    await call(user(client), "select public.confirm_completion($1)", [contract]);
    const done = await val<{ s: string }>(user(m1), "select public.confirm_completion($1) as s", [contract]);
    expect(done.s).toBe("completed");
  });

  it("the new leader manages tasks of the active contract; the former leader no longer does", async () => {
    const team = await teamWith([m1]);
    const contract = await hire(team);
    const { id } = await request(user(lead), team, m1);
    await respond(user(m1), id, true);
    const create = (who: Who) =>
      call(who, "select public.create_task($1, $2::text, null::text, $3, null::date)", [contract, "Configurar ambiente", m1]);
    expect(await failureOf(create(user(m1)))).toBeNull();
    expect(await failureOf(create(user(lead)))).not.toBeNull();
  });

  it("the leader can hand over only to someone in every active contract", async () => {
    const team = await teamWith([m1]);
    await hire(team);
    const late = await addUser(db, { email: `late-${Math.random().toString(36).slice(2, 7)}@example.com`, role: "developer", name: "Chegou Depois" });
    const email = (await db.query<{ email: string }>("select email from auth.users where id = $1", [late])).rows[0].email;
    await call(user(lead), "select public.invite_to_team($1, $2::text)", [team, email]);
    const inv = (await db.query<{ id: string }>("select id from public.team_invitations where invitee_id = $1", [late])).rows[0];
    await call(user(late), "select public.respond_team_invitation($1, true)", [inv.id]);

    const failure = await failureOf(request(user(lead), team, late));
    expect(failure?.code).toBe("55000");
    expect(failure?.message).toContain("target_not_in_contracts");
    expect(await failureOf(request(user(lead), team, m1))).toBeNull();
  });

  it("the roster guard is checked again when accepting", async () => {
    const team = await teamWith([m1]);
    const contract = await hire(team);
    const { id } = await request(user(lead), team, m1);
    await db.query("delete from public.contract_participants where contract_id = $1 and developer_id = $2", [contract, m1]);
    const failure = await failureOf(respond(user(m1), id, true));
    expect(failure?.message).toContain("target_not_in_contracts");
    expect(await leaderOf(team)).toBe(lead);
  });

  it("finished contracts do not block a transfer", async () => {
    const team = await teamWith([m1]);
    const contract = await hire(team);
    await call(user(lead), "select public.cancel_contract($1, $2::text)", [contract, "Cancelando para o teste agora."]);
    const late = await addUser(db, { email: `late2-${Math.random().toString(36).slice(2, 7)}@example.com`, role: "developer", name: "Outro" });
    const email = (await db.query<{ email: string }>("select email from auth.users where id = $1", [late])).rows[0].email;
    await call(user(lead), "select public.invite_to_team($1, $2::text)", [team, email]);
    const inv = (await db.query<{ id: string }>("select id from public.team_invitations where invitee_id = $1", [late])).rows[0];
    await call(user(late), "select public.respond_team_invitation($1, true)", [inv.id]);
    expect(await failureOf(request(user(lead), team, late))).toBeNull();
  });
});

describe("who sees transfer requests (RLS)", () => {
  it("only the two people involved read a request", async () => {
    const team = await teamWith([m1, m2]);
    await request(user(lead), team, m1);
    const read = (who: Who) => call(who, "select 1 from public.team_leadership_transfers where team_id = $1", [team]);
    expect((await read(user(lead))).rows).toHaveLength(1);
    expect((await read(user(m1))).rows).toHaveLength(1);
    expect((await read(user(m2))).rows).toHaveLength(0);
    expect((await read(user(outsider))).rows).toHaveLength(0);
    expect((await failureOf(read({ role: "anon" })))?.code).toBe("42501");
  });
  it("nobody writes the table directly", async () => {
    const team = await teamWith([m1]);
    const { id } = await request(user(lead), team, m1);
    for (const who of [user(lead), user(m1), user(outsider)]) {
      expect((await failureOf(call(who, "update public.teams set leader_id = $2 where id = $1", [team, m1])))?.code).toBe("42501");
      expect((await failureOf(call(who, "update public.team_leadership_transfers set status = 'accepted' where id = $1", [id])))?.code).toBe("42501");
      expect((await failureOf(call(who, "insert into public.team_leadership_transfers (team_id, from_id, to_id) values ($1, $2, $3)", [team, lead, m1])))?.code).toBe("42501");
    }
  });
});
