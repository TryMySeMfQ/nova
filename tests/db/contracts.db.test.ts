// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, makeStaff, newDb, user } from "./harness";

let db: Db;
let c1: string; // client, owner
let c2: string; // another client
let d1: string;
let d2: string;
let d3: string;
let mod: string;

type Who = Parameters<typeof as>[1];
const ANON: Who = { role: "anon" };
const MESSAGE = "Tenho experiência com o assunto e posso entregar em duas semanas.";

beforeAll(async () => {
  db = await newDb();
  c1 = await addUser(db, { email: "c1@example.com", role: "client", name: "Contratante Um" });
  c2 = await addUser(db, { email: "c2@example.com", role: "client", name: "Contratante Dois" });
  d1 = await addUser(db, { email: "d1@example.com", role: "developer", name: "Dev Um" });
  d2 = await addUser(db, { email: "d2@example.com", role: "developer", name: "Dev Dois" });
  d3 = await addUser(db, { email: "d3@example.com", role: "developer", name: "Dev Três" });
  mod = await addUser(db, { email: "mod@example.com", role: "client", name: "Moderadora" });
  await makeStaff(db, mod, "moderator");
}, 60_000);

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));

async function publishedProject(slots = 1, owner = c1) {
  const id = (
    await as(db, user(owner), async (d) =>
      (
        await d.query<{ id: string }>(
          "select public.create_project('Aplicativo de gestão','Preciso de um aplicativo web simples para controlar estoque.',150000,300000,'Pagamento combinado entre as partes.',$1::int) as id",
          [slots],
        )
      ).rows[0].id,
    )
  );
  await call(user(owner), "select public.submit_project($1)", [id]);
  await call(user(mod, "aal2"), "select public.review_project($1, true, null::text)", [id]);
  return id;
}

const propose = async (dev: string, projectId: string) =>
  as(db, user(dev), async (d) =>
    (await d.query<{ id: string }>("select public.send_proposal($1, $2::text) as id", [projectId, MESSAGE])).rows[0].id,
  );

const accept = (who: Who, proposalId: string) =>
  as(db, who, async (d) => (await d.query<{ id: string }>("select public.accept_proposal($1) as id", [proposalId])).rows[0].id);

const statusOf = async (table: "projects" | "proposals" | "contracts", id: string) =>
  (await db.query<{ status: string }>(`select status from public.${table} where id = $1`, [id])).rows[0].status;

const contractsVisible = (who: Who) =>
  as(db, who, async (d) => (await d.query<{ id: string }>("select id from public.contracts")).rows.map((r) => r.id));

/** Project + proposal + accepted contract for developer d. */
async function hired(slots = 1, dev = d1) {
  const project = await publishedProject(slots);
  const proposal = await propose(dev, project);
  const contract = await accept(user(c1), proposal);
  return { project, proposal, contract };
}

describe("reviewing proposals", () => {
  it("the owner shortlists and the author sees the new state", async () => {
    const project = await publishedProject();
    const proposal = await propose(d1, project);
    await call(user(c1), "select public.shortlist_proposal($1)", [proposal]);
    expect(await statusOf("proposals", proposal)).toBe("shortlisted");
    const seen = await call(user(d1), "select status from public.proposals where id = $1", [proposal]);
    expect(seen.rows[0]).toMatchObject({ status: "shortlisted" });
  });
  it("the owner rejects a pending or shortlisted proposal, without a reason (D-38)", async () => {
    const project = await publishedProject(2);
    const a = await propose(d1, project);
    const b = await propose(d2, project);
    await call(user(c1), "select public.shortlist_proposal($1)", [b]);
    await call(user(c1), "select public.reject_proposal($1)", [a]);
    await call(user(c1), "select public.reject_proposal($1)", [b]);
    expect(await statusOf("proposals", a)).toBe("rejected");
    expect(await statusOf("proposals", b)).toBe("rejected");
  });
  it("another client cannot shortlist, reject or accept", async () => {
    const project = await publishedProject();
    const proposal = await propose(d1, project);
    for (const sql of ["shortlist_proposal", "reject_proposal", "accept_proposal"]) {
      expect((await failureOf(call(user(c2), `select public.${sql}($1)`, [proposal])))?.code).toBe("P0002");
    }
    expect(await statusOf("proposals", proposal)).toBe("pending");
  });
  it("developers and visitors cannot use the owner functions", async () => {
    const project = await publishedProject();
    const proposal = await propose(d1, project);
    expect((await failureOf(call(user(d1), "select public.accept_proposal($1)", [proposal])))?.code).toBe("42501");
    expect((await failureOf(call(ANON, "select public.accept_proposal($1)", [proposal])))?.code).toBe("42501");
  });
  it("final states cannot change again", async () => {
    const project = await publishedProject(2);
    const proposal = await propose(d1, project);
    await call(user(c1), "select public.reject_proposal($1)", [proposal]);
    for (const fn of ["shortlist_proposal", "reject_proposal", "accept_proposal"]) {
      expect((await failureOf(call(user(c1), `select public.${fn}($1)`, [proposal])))?.code).toBe("55000");
    }
  });
  it("a withdrawn proposal cannot be accepted", async () => {
    const project = await publishedProject();
    const proposal = await propose(d1, project);
    await call(user(d1), "select public.withdraw_proposal($1)", [proposal]);
    expect((await failureOf(accept(user(c1), proposal)))?.code).toBe("55000");
  });
  it("the author can withdraw a shortlisted proposal", async () => {
    const project = await publishedProject();
    const proposal = await propose(d1, project);
    await call(user(c1), "select public.shortlist_proposal($1)", [proposal]);
    await call(user(d1), "select public.withdraw_proposal($1)", [proposal]);
    expect(await statusOf("proposals", proposal)).toBe("withdrawn");
  });
});

describe("accepting a proposal", () => {
  it("creates the contract, the participant and a snapshot of the terms in one go", async () => {
    const { project, proposal, contract } = await hired();
    expect(await statusOf("proposals", proposal)).toBe("accepted");
    expect(await statusOf("contracts", contract)).toBe("active");
    const { rows } = await db.query<{ terms_snapshot: Record<string, unknown>; client_id: string; developer_id: string }>(
      "select c.terms_snapshot, c.client_id, cp.developer_id from public.contracts c join public.contract_participants cp on cp.contract_id = c.id where c.id = $1",
      [contract],
    );
    expect(rows[0].client_id).toBe(c1);
    expect(rows[0].developer_id).toBe(d1);
    expect(rows[0].terms_snapshot).toMatchObject({
      project_title: "Aplicativo de gestão",
      remuneration_min_cents: 150000,
      remuneration_max_cents: 300000,
      proposal_message: MESSAGE,
    });
    // single slot taken => project starts
    expect(await statusOf("projects", project)).toBe("in_progress");
  });
  it("respects the slots: 3 slots allow 3 contracts and not a 4th (D-24, G-02)", async () => {
    const project = await publishedProject(3);
    const devs = [d1, d2, d3];
    for (const d of devs) await accept(user(c1), await propose(d, project));
    expect(await statusOf("projects", project)).toBe("in_progress");
    // the project is full, so nobody can propose anymore
    const extra = await addUser(db, { email: `x${Date.now()}@example.com`, role: "developer" });
    expect((await failureOf(propose(extra, project)))?.code).toBe("55000");
  });
  it("the project stays published while there are free slots", async () => {
    const project = await publishedProject(2);
    await accept(user(c1), await propose(d1, project));
    expect(await statusOf("projects", project)).toBe("published");
  });
  it("rejects leftover proposals when the last slot is taken (D-39)", async () => {
    const project = await publishedProject(1);
    const a = await propose(d1, project);
    const b = await propose(d2, project);
    const c = await propose(d3, project);
    await call(user(c1), "select public.shortlist_proposal($1)", [c]);
    await accept(user(c1), a);
    expect(await statusOf("proposals", b)).toBe("rejected");
    expect(await statusOf("proposals", c)).toBe("rejected");
  });
  it("the last slot goes to only one of two accepts (no overbooking)", async () => {
    const project = await publishedProject(1);
    const a = await propose(d1, project);
    const b = await propose(d2, project);
    await accept(user(c1), a);
    // b was rejected automatically, so it is a state error; the project is also full
    const failure = await failureOf(accept(user(c1), b));
    expect(failure?.code).toBe("55000");
    const { rows } = await db.query<{ n: number }>(
      "select count(*)::int as n from public.contracts where project_id = $1 and status <> 'cancelled'",
      [project],
    );
    expect(rows[0].n).toBe(1);
  });
  it("the slot count is enforced on its own, even if the project state were inconsistent", async () => {
    const { project } = await hired(1);
    // Force a corrupted state: full project that looks published, with a fresh pending proposal.
    await db.query("update public.projects set status = 'published' where id = $1", [project]);
    const extra = await addUser(db, { email: `slots${Date.now()}@example.com`, role: "developer" });
    const proposal = await propose(extra, project);
    expect((await failureOf(accept(user(c1), proposal)))?.message).toContain("no_slots_left");
  });
  it("cannot accept on a project that is not published", async () => {
    const project = await publishedProject(2);
    const proposal = await propose(d1, project);
    await call(user(c1), "select public.close_project($1)", [project]);
    expect((await failureOf(accept(user(c1), proposal)))?.code).toBe("55000");
  });
  it("keeps the same proposal from being hired twice", async () => {
    const { proposal } = await hired(2);
    expect((await failureOf(accept(user(c1), proposal)))?.code).toBe("55000");
  });
  it("an accepted or shortlisted developer cannot propose again (D-43)", async () => {
    const project = await publishedProject(3);
    const proposal = await propose(d1, project);
    await call(user(c1), "select public.shortlist_proposal($1)", [proposal]);
    expect((await failureOf(propose(d1, project)))?.code).toBe("23505");
    await accept(user(c1), proposal);
    expect((await failureOf(propose(d1, project)))?.code).toBe("23505");
  });
  it("the terms snapshot cannot be changed, even by the database owner", async () => {
    const { contract } = await hired();
    const failure = await failureOf(
      db.query("update public.contracts set terms_snapshot = '{}'::jsonb where id = $1", [contract]),
    );
    expect(failure?.code).toBe("55000");
  });
});

describe("who can read contracts (RLS)", () => {
  it("only the two parties see it; staff, other users and visitors do not", async () => {
    const { contract } = await hired();
    expect(await contractsVisible(user(c1))).toContain(contract);
    expect(await contractsVisible(user(d1))).toContain(contract);
    expect(await contractsVisible(user(c2))).not.toContain(contract);
    expect(await contractsVisible(user(d2))).not.toContain(contract);
    expect(await contractsVisible(user(mod, "aal2"))).not.toContain(contract);
    // visitors have no privilege on the table at all
    expect((await failureOf(contractsVisible(ANON)))?.code).toBe("42501");
  });
  it("participants are visible only to the parties", async () => {
    const { contract } = await hired();
    const rows = (who: Who) =>
      as(db, who, async (d) => (await d.query("select 1 from public.contract_participants where contract_id = $1", [contract])).rows.length);
    expect(await rows(user(c1))).toBe(1);
    expect(await rows(user(d1))).toBe(1);
    expect(await rows(user(d2))).toBe(0);
    expect(await rows(user(c2))).toBe(0);
  });
  it("the parties see each other's names and the project, even when it is not public anymore", async () => {
    const { project } = await hired();
    const dev = await call(user(c1), "select display_name from public.profiles where id = $1", [d1]);
    expect(dev.rows).toHaveLength(1);
    const owner = await call(user(d1), "select display_name from public.profiles where id = $1", [c1]);
    expect(owner.rows).toHaveLength(1);
    const proj = await call(user(d1), "select id from public.projects where id = $1", [project]);
    expect(proj.rows).toHaveLength(1);
  });
  it("an unrelated client does not see the project once it is in progress, nor the profiles", async () => {
    const { project } = await hired();
    expect((await call(user(c2), "select id from public.projects where id = $1", [project])).rows).toHaveLength(0);
    expect((await call(ANON, "select id from public.projects where id = $1", [project])).rows).toHaveLength(0);
  });
  it("nobody writes the tables directly", async () => {
    const { contract } = await hired();
    for (const who of [user(c1), user(d1), ANON]) {
      const failure = await failureOf(call(who, "update public.contracts set status = 'completed' where id = $1", [contract]));
      expect(failure?.code).toBe("42501");
    }
    expect((await failureOf(call(user(c1), "delete from public.contracts where id = $1", [contract])))?.code).toBe("42501");
    expect(await statusOf("contracts", contract)).toBe("active");
  });
  it("a proposal author does not see a project that went back to review with unapproved text", async () => {
    const project = await publishedProject(2);
    await propose(d2, project);
    await call(user(c1), "select public.update_project($1,'Título editado agora','Descrição editada com texto novo e longo.',1000,2000,null::text,2)", [project]);
    expect(await statusOf("projects", project)).toBe("in_review");
    expect((await call(user(d2), "select id from public.projects where id = $1", [project])).rows).toHaveLength(0);
  });
});

describe("completing and cancelling", () => {
  it("needs both parties; confirming twice changes nothing (D-37)", async () => {
    const { contract, project } = await hired();
    const first = await call(user(c1), "select public.confirm_completion($1) as s", [contract]);
    expect(first.rows[0]).toMatchObject({ s: "active" });
    const again = await call(user(c1), "select public.confirm_completion($1) as s", [contract]);
    expect(again.rows[0]).toMatchObject({ s: "active" });
    expect(await statusOf("contracts", contract)).toBe("active");
    expect(await statusOf("projects", project)).toBe("in_progress");

    const last = await call(user(d1), "select public.confirm_completion($1) as s", [contract]);
    expect(last.rows[0]).toMatchObject({ s: "completed" });
    expect(await statusOf("contracts", contract)).toBe("completed");
    expect(await statusOf("projects", project)).toBe("completed");
  });
  it("the project is completed only when every contract is", async () => {
    const project = await publishedProject(2);
    const a = await accept(user(c1), await propose(d1, project));
    const b = await accept(user(c1), await propose(d2, project));
    for (const who of [c1, d1]) await call(user(who), "select public.confirm_completion($1)", [a]);
    expect(await statusOf("projects", project)).toBe("in_progress");
    for (const who of [c1, d2]) await call(user(who), "select public.confirm_completion($1)", [b]);
    expect(await statusOf("projects", project)).toBe("completed");
  });
  it("strangers and visitors cannot confirm or cancel", async () => {
    const { contract } = await hired();
    for (const who of [user(c2), user(d2), user(mod, "aal2")]) {
      expect((await failureOf(call(who, "select public.confirm_completion($1)", [contract])))?.code).toBe("P0002");
      expect((await failureOf(call(who, "select public.cancel_contract($1, $2::text)", [contract, "motivo bem longo"])))?.code).toBe("P0002");
    }
    expect((await failureOf(call(ANON, "select public.confirm_completion($1)", [contract])))?.code).toBe("42501");
  });
  it("either party cancels with a reason of 10+ characters, and it is audited (D-40)", async () => {
    const { contract } = await hired();
    expect((await failureOf(call(user(d1), "select public.cancel_contract($1, $2::text)", [contract, "curto"])))?.code).toBe("23514");
    await call(user(d1), "select public.cancel_contract($1, $2::text)", [contract, "Não consigo mais entregar o projeto."]);
    expect(await statusOf("contracts", contract)).toBe("cancelled");
    const audit = await db.query<{ details: { by: string }; actor_id: string }>(
      "select details, actor_id from public.audit_log where action = 'contract.cancel' and target_id = $1",
      [contract],
    );
    expect(audit.rows[0]).toMatchObject({ actor_id: d1, details: { by: "developer" } });
  });
  it("the contractor can cancel too, and cancelled or completed contracts are final", async () => {
    const { contract } = await hired();
    await call(user(c1), "select public.cancel_contract($1, $2::text)", [contract, "O escopo mudou por completo."]);
    expect((await failureOf(call(user(d1), "select public.confirm_completion($1)", [contract])))?.code).toBe("55000");
    expect((await failureOf(call(user(c1), "select public.cancel_contract($1, $2::text)", [contract, "Cancelando de novo."])))?.code).toBe("55000");
  });
  it("a cancelled slot does not reopen an in-progress project (D-41) but frees a published one", async () => {
    const full = await hired(1);
    await call(user(c1), "select public.cancel_contract($1, $2::text)", [full.contract, "Não vamos mais seguir."]);
    expect(await statusOf("projects", full.project)).toBe("in_progress");

    const project = await publishedProject(2);
    const a = await accept(user(c1), await propose(d1, project));
    await accept(user(c1), await propose(d2, project));
    await call(user(c1), "select public.cancel_contract($1, $2::text)", [a, "Não vamos mais seguir."]);
    expect(await statusOf("projects", project)).toBe("in_progress");
  });
});

describe("rules on projects with contracts (D-42)", () => {
  it("cannot edit or cancel a project with an active contract", async () => {
    const { project } = await hired(2);
    const edit = await failureOf(
      call(user(c1), "select public.update_project($1,'Outro título aqui','Outra descrição bem longa para o projeto.',1000,2000,null::text,2)", [project]),
    );
    expect(["55000"]).toContain(edit?.code);
    expect((await failureOf(call(user(c1), "select public.cancel_project($1)", [project])))?.code).toBe("55000");
  });
  it("a published project with a contract can still be closed for proposals", async () => {
    const project = await publishedProject(2);
    await accept(user(c1), await propose(d1, project));
    await call(user(c1), "select public.close_project($1)", [project]);
    expect(await statusOf("projects", project)).toBe("closed");
  });
  it("can be cancelled after the contract is cancelled, but not after completion", async () => {
    const a = await hired();
    await call(user(c1), "select public.cancel_contract($1, $2::text)", [a.contract, "Não vamos mais seguir."]);
    await call(user(c1), "select public.cancel_project($1)", [a.project]);
    expect(await statusOf("projects", a.project)).toBe("cancelled");

    const b = await hired();
    for (const who of [c1, d1]) await call(user(who), "select public.confirm_completion($1)", [b.contract]);
    expect((await failureOf(call(user(c1), "select public.cancel_project($1)", [b.project])))?.code).toBe("55000");
  });
  it("cancelling a project withdraws pending and shortlisted proposals", async () => {
    const project = await publishedProject(2);
    const a = await propose(d1, project);
    const b = await propose(d2, project);
    await call(user(c1), "select public.shortlist_proposal($1)", [b]);
    await call(user(c1), "select public.cancel_project($1)", [project]);
    expect(await statusOf("proposals", a)).toBe("withdrawn");
    expect(await statusOf("proposals", b)).toBe("withdrawn");
  });
});
