// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, makeStaff, newDb, user } from "./harness";

let db: Db;
let c1: string; // client, owner
let c2: string; // unrelated client
let d1: string; // individual hire
let d2: string; // unrelated developer
let lead: string;
let m1: string;
let m2: string;
let mod: string;

type Who = Parameters<typeof as>[1];
const ANON: Who = { role: "anon" };
const MESSAGE = "Tenho experiência com o assunto e posso entregar em duas semanas.";
const TEAM_MESSAGE = "Somos uma equipe com experiência e entregamos em três semanas.";

beforeAll(async () => {
  db = await newDb();
  c1 = await addUser(db, { email: "c1@example.com", role: "client", name: "Contratante Um" });
  c2 = await addUser(db, { email: "c2@example.com", role: "client", name: "Contratante Dois" });
  d1 = await addUser(db, { email: "d1@example.com", role: "developer", name: "Dev Um" });
  d2 = await addUser(db, { email: "d2@example.com", role: "developer", name: "Dev Dois" });
  lead = await addUser(db, { email: "lead@example.com", role: "developer", name: "Líder" });
  m1 = await addUser(db, { email: "m1@example.com", role: "developer", name: "Membro Um" });
  m2 = await addUser(db, { email: "m2@example.com", role: "developer", name: "Membro Dois" });
  mod = await addUser(db, { email: "mod@example.com", role: "client", name: "Moderadora" });
  await makeStaff(db, mod, "moderator");
}, 60_000);

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));
const val = async <T>(who: Who, sql: string, params: unknown[] = []) => (await call(who, sql, params)).rows[0] as T;

async function publishedProject(slots = 1, owner = c1) {
  const id = (
    await val<{ id: string }>(
      user(owner),
      "select public.create_project('Aplicativo de gestão','Preciso de um aplicativo web simples para controlar estoque.',150000,300000,'Pagamento combinado entre as partes.',$1::int) as id",
      [slots],
    )
  ).id;
  await call(user(owner), "select public.submit_project($1)", [id]);
  await call(user(mod, "aal2"), "select public.review_project($1, true, null::text)", [id]);
  return id;
}

const propose = async (dev: string, projectId: string) =>
  (await val<{ id: string }>(user(dev), "select public.send_proposal($1, $2::text) as id", [projectId, MESSAGE])).id;

const accept = async (who: Who, proposalId: string) =>
  (await val<{ id: string }>(who, "select public.accept_proposal($1) as id", [proposalId])).id;

/** Individual contract, active. */
async function hired(slots = 1, dev = d1) {
  const project = await publishedProject(slots);
  const proposal = await propose(dev, project);
  const contract = await accept(user(c1), proposal);
  return { project, proposal, contract };
}

const createTeam = async (leader = lead, name = `Equipe ${Math.random().toString(36).slice(2, 7)}`) =>
  (await val<{ id: string }>(user(leader), "select public.create_team($1::text) as id", [name])).id;

async function teamWith(members: string[]) {
  const team = await createTeam();
  for (const m of members) {
    const email = (await db.query<{ email: string }>("select email from auth.users where id = $1", [m])).rows[0].email;
    await call(user(lead), "select public.invite_to_team($1, $2::text)", [team, email]);
    const inv = (
      await db.query<{ id: string }>(
        "select id from public.team_invitations where team_id = $1 and invitee_id = $2 and status = 'pending'",
        [team, m],
      )
    ).rows[0];
    await call(user(m), "select public.respond_team_invitation($1, true)", [inv.id]);
  }
  return team;
}

async function publishedTeamProject(slots = 1) {
  const id = (
    await val<{ id: string }>(
      user(c1),
      "select public.create_project('Plataforma para equipes','Precisamos de uma equipe para construir uma plataforma completa.',500000,900000,null::text,$1::int) as id",
      [slots],
    )
  ).id;
  await call(user(c1), "select public.set_project_modality($1, 'team')", [id]);
  await call(user(c1), "select public.submit_project($1)", [id]);
  await call(user(mod, "aal2"), "select public.review_project($1, true, null::text)", [id]);
  return id;
}

/** Team contract, active: leader + members. */
async function hiredTeam(members: string[]) {
  const team = await teamWith(members);
  const project = await publishedTeamProject();
  const proposal = (
    await val<{ id: string }>(user(lead), "select public.send_team_proposal($1, $2, $3::text) as id", [project, team, TEAM_MESSAGE])
  ).id;
  const contract = await accept(user(c1), proposal);
  return { team, project, proposal, contract };
}

const createTask = (who: Who, contractId: string, title: string, assignedTo: string | null = null, dueDate: string | null = null) =>
  val<{ id: string }>(who, "select public.create_task($1, $2::text, null::text, $3, $4::date) as id", [contractId, title, assignedTo, dueDate]);

const tasksOf = (who: Who, contractId: string) =>
  as(db, who, async (d) => (await d.query<{ id: string }>("select id from public.tasks where contract_id = $1", [contractId])).rows.map((r) => r.id));

const statusOf = async (taskId: string) =>
  (await db.query<{ status: string }>("select status from public.tasks where id = $1", [taskId])).rows[0].status;

describe("creating tasks", () => {
  it("the client creates a task on an active individual contract", async () => {
    const { contract } = await hired();
    const task = await createTask(user(c1), contract, "Configurar ambiente", d1);
    expect(task.id).toBeTruthy();
    expect(await tasksOf(user(c1), contract)).toContain(task.id);
  });
  it("the hired developer also creates and assigns to themselves", async () => {
    const { contract } = await hired();
    const task = await createTask(user(d1), contract, "Escrever testes", d1);
    expect(await statusOf(task.id)).toBe("todo");
  });
  it("an unrelated client or developer cannot create a task", async () => {
    const { contract } = await hired();
    expect((await failureOf(createTask(user(c2), contract, "Invasão", null)))?.code).toBe("P0002");
    expect((await failureOf(createTask(user(d2), contract, "Invasão", null)))?.code).toBe("P0002");
  });
  it("cannot assign to someone outside the contract (invalid_assignee)", async () => {
    const { contract } = await hired();
    expect((await failureOf(createTask(user(c1), contract, "Tarefa", d2)))?.code).toBe("23514");
  });
  it("cannot create a task once the contract is no longer active", async () => {
    const { contract } = await hired();
    await call(user(c1), "select public.cancel_contract($1, $2::text)", [contract, "O escopo mudou por completo."]);
    expect((await failureOf(createTask(user(c1), contract, "Tarde demais", null)))?.code).toBe("55000");
  });
  it("in a team contract, only the leader creates tasks, not a regular member", async () => {
    const { contract } = await hiredTeam([m1, m2]);
    expect((await failureOf(createTask(user(m1), contract, "Tarefa de membro", m1)))?.code).toBe("P0002");
    const task = await createTask(user(lead), contract, "Tarefa da liderança", m1);
    expect(task.id).toBeTruthy();
  });
  it("the client manages tasks on a team contract too", async () => {
    const { contract } = await hiredTeam([m1]);
    const task = await createTask(user(c1), contract, "Tarefa do contratante", m1);
    expect(task.id).toBeTruthy();
  });
});

describe("who can read tasks (RLS)", () => {
  it("the client and the participants see it; unrelated people and staff do not", async () => {
    const { contract } = await hired();
    const task = await createTask(user(c1), contract, "Visível só às partes", d1);
    expect(await tasksOf(user(c1), contract)).toContain(task.id);
    expect(await tasksOf(user(d1), contract)).toContain(task.id);
    expect(await tasksOf(user(c2), contract)).not.toContain(task.id);
    expect(await tasksOf(user(d2), contract)).not.toContain(task.id);
    expect(await tasksOf(user(mod, "aal2"), contract)).not.toContain(task.id);
    expect((await failureOf(tasksOf(ANON, contract)))?.code).toBe("42501");
  });
  it("every team member sees the team's tasks, even one not assigned", async () => {
    const { contract } = await hiredTeam([m1, m2]);
    const task = await createTask(user(lead), contract, "Tarefa compartilhada", m1);
    expect(await tasksOf(user(lead), contract)).toContain(task.id);
    expect(await tasksOf(user(m2), contract)).toContain(task.id);
  });
});

describe("updating, moving and deleting tasks", () => {
  it("the manager edits title, assignee and due date", async () => {
    const { contract } = await hired();
    const task = await createTask(user(c1), contract, "Rascunho", null);
    await call(user(c1), "select public.update_task($1, $2::text, 'Mais detalhes aqui.', $3, $4::date)", [task.id, "Título final", d1, "2027-01-10"]);
    const row = (await db.query<{ title: string; assigned_to: string; due_date: string }>("select title, assigned_to, due_date::text from public.tasks where id = $1", [task.id])).rows[0];
    expect(row).toMatchObject({ title: "Título final", assigned_to: d1, due_date: "2027-01-10" });
  });
  it("the assignee moves their own task across the board", async () => {
    const { contract } = await hired();
    const task = await createTask(user(c1), contract, "Implementar", d1);
    await call(user(d1), "select public.set_task_status($1, 'doing')", [task.id]);
    expect(await statusOf(task.id)).toBe("doing");
    await call(user(d1), "select public.set_task_status($1, 'done')", [task.id]);
    expect(await statusOf(task.id)).toBe("done");
  });
  it("the manager moves any task, even one assigned to someone else", async () => {
    const { contract } = await hiredTeam([m1, m2]);
    const task = await createTask(user(lead), contract, "Tarefa do membro", m1);
    await call(user(lead), "select public.set_task_status($1, 'doing')", [task.id]);
    expect(await statusOf(task.id)).toBe("doing");
  });
  it("a team member who is not the assignee nor the leader cannot move the task", async () => {
    const { contract } = await hiredTeam([m1, m2]);
    const task = await createTask(user(lead), contract, "Tarefa do m1", m1);
    expect((await failureOf(call(user(m2), "select public.set_task_status($1, 'doing')", [task.id])))?.code).toBe("P0002");
  });
  it("only the manager deletes a task, not a regular team member assigned to it", async () => {
    const { contract } = await hiredTeam([m1, m2]);
    const task = await createTask(user(lead), contract, "Para apagar", m1);
    expect((await failureOf(call(user(m1), "select public.delete_task($1)", [task.id])))?.code).toBe("P0002");
    await call(user(lead), "select public.delete_task($1)", [task.id]);
    expect(await tasksOf(user(lead), contract)).not.toContain(task.id);
  });
  it("nothing changes once the contract is completed", async () => {
    const { contract } = await hired();
    const task = await createTask(user(c1), contract, "Vai concluir", d1);
    for (const who of [c1, d1]) await call(user(who), "select public.confirm_completion($1)", [contract]);
    expect((await failureOf(call(user(d1), "select public.set_task_status($1, 'done')", [task.id])))?.code).toBe("55000");
    expect((await failureOf(call(user(c1), "select public.delete_task($1)", [task.id])))?.code).toBe("55000");
  });
  it("nobody writes the table directly", async () => {
    const { contract } = await hired();
    const task = await createTask(user(c1), contract, "Protegida", d1);
    for (const who of [user(c1), user(d1), ANON]) {
      expect((await failureOf(call(who, "update public.tasks set status = 'done' where id = $1", [task.id])))?.code).toBe("42501");
    }
    expect((await failureOf(call(user(c1), "delete from public.tasks where id = $1", [task.id])))?.code).toBe("42501");
    expect(await statusOf(task.id)).toBe("todo");
  });
});
