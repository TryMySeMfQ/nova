// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, makeStaff, newDb, user } from "./harness";

let db: Db;
let client: string;
let other: string; // another client
let dev: string;
let dev2: string;
let mod: string;
let admin: string;

type Who = Parameters<typeof as>[1];
const ANON: Who = { role: "anon" };
const MESSAGE = "Posso fazer este projeto com qualidade e no prazo combinado.";

beforeAll(async () => {
  db = await newDb();
  client = await addUser(db, { email: "client@example.com", role: "client", name: "Contratante" });
  other = await addUser(db, { email: "other@example.com", role: "client", name: "Outro Contratante" });
  dev = await addUser(db, { email: "dev@example.com", role: "developer", name: "Dev" });
  dev2 = await addUser(db, { email: "dev2@example.com", role: "developer", name: "Dev Dois" });
  mod = await addUser(db, { email: "mod@example.com", role: "client", name: "Moderadora" });
  admin = await addUser(db, { email: "admin@example.com", role: "client", name: "Admin" });
  await makeStaff(db, mod, "moderator");
  await makeStaff(db, admin, "administrator");
}, 60_000);

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));
const val = async <T>(who: Who, sql: string, params: unknown[] = []) => (await call(who, sql, params)).rows[0] as T;
const MOD = user("", "aal2");

async function publishedProject(owner = client) {
  const id = (await val<{ id: string }>(user(owner),
    "select public.create_project('Projeto para testes','Descrição longa o bastante para o projeto de testes.',100000,200000,null::text,1) as id")).id;
  await call(user(owner), "select public.submit_project($1)", [id]);
  await call(user(mod, "aal2"), "select public.review_project($1, true, null::text)", [id]);
  return id;
}
const propose = async (d = dev, project?: string) => {
  const p = project ?? (await publishedProject());
  const id = (await val<{ id: string }>(user(d), "select public.send_proposal($1, $2::text) as id", [p, MESSAGE])).id;
  return { project: p, proposal: id };
};
const comment = async (project: string, who = dev, body = "Ótimo projeto, tenho interesse.") =>
  (await val<{ id: string }>(user(who), "select public.post_comment($1, $2::text) as id", [project, body])).id;
const report = (who: Who, type: string, target: string, reason = "spam", details: string | null = null) =>
  call(who, "select public.create_report($1::public.report_target, $2, $3::public.report_reason, $4::text) as id", [type, target, reason, details]);
const resolve = (who: Who, id: string, action: string, note: string | null = "Nota de moderação válida.") =>
  call(who, "select public.resolve_report($1, $2, $3::text)", [id, action, note]);
const statusOfProject = async (id: string) =>
  (await db.query<{ status: string }>("select status from public.projects where id = $1", [id])).rows[0].status;

describe("comments (D-50)", () => {
  it("signed-in users comment on a published project and others read it", async () => {
    const project = await publishedProject();
    const id = await comment(project);
    expect((await call(user(client), "select 1 from public.project_comments where id = $1", [id])).rows).toHaveLength(1);
    expect((await call(user(dev2), "select 1 from public.project_comments where id = $1", [id])).rows).toHaveLength(1);
  });
  it("visitors cannot read or write", async () => {
    const project = await publishedProject();
    expect((await failureOf(call(ANON, "select 1 from public.project_comments")))?.code).toBe("42501");
    expect((await failureOf(call(ANON, "select public.post_comment($1, 'oi')", [project])))?.code).toBe("42501");
  });
  it("does not accept comments on projects that are not published", async () => {
    const draft = (await val<{ id: string }>(user(client),
      "select public.create_project('Rascunho do teste','Descrição longa o bastante para o rascunho.',100,200,null::text,1) as id")).id;
    expect((await failureOf(call(user(dev), "select public.post_comment($1, 'oi')", [draft])))?.code).toBe("55000");
  });
  it("validates the size of the text and rate-limits spam", async () => {
    const project = await publishedProject();
    expect((await failureOf(call(user(dev), "select public.post_comment($1, '   ')", [project])))?.code).toBe("23514");
    expect((await failureOf(call(user(dev), "select public.post_comment($1, $2)", [project, "a".repeat(1001)])))?.code).toBe("23514");
    const spammer = await addUser(db, { email: `spam${Date.now()}@example.com`, role: "developer" });
    for (let i = 0; i < 5; i++) await comment(project, spammer);
    expect((await failureOf(call(user(spammer), "select public.post_comment($1, 'mais um')", [project])))?.code).toBe("54000");
  });
  it("the author deletes their comment; nobody else can", async () => {
    const project = await publishedProject();
    const id = await comment(project);
    expect((await failureOf(call(user(dev2), "select public.delete_comment($1)", [id])))?.code).toBe("P0002");
    await call(user(dev), "select public.delete_comment($1)", [id]);
    expect((await call(user(client), "select 1 from public.project_comments where id = $1", [id])).rows).toHaveLength(0);
  });
  it("comment authors' names are visible to signed-in users", async () => {
    const project = await publishedProject();
    await comment(project, other);
    expect((await call(user(dev), "select 1 from public.profiles where id = $1", [other])).rows).toHaveLength(1);
  });
});

describe("reports (D-49)", () => {
  it("a signed-in user reports a project, a comment, a profile and a message", async () => {
    const { project, proposal } = await propose();
    const c = await comment(project, dev2);
    expect(await failureOf(report(user(client), "comment", c))).toBeNull();
    expect(await failureOf(report(user(dev), "project", project, "fraud", "Parece golpe."))).toBeNull();
    expect(await failureOf(report(user(client), "profile", dev2, "abuse"))).toBeNull();

    const conv = (await val<{ id: string }>(user(dev), "select public.start_conversation($1) as id", [proposal])).id;
    const msg = (await val<{ id: string }>(user(dev), "select public.send_message($1, 'Olá, tudo bem?') as id", [conv])).id;
    expect(await failureOf(report(user(client), "message", msg))).toBeNull();
  });
  it("cannot report yourself or things you cannot see", async () => {
    const { project, proposal } = await propose();
    expect((await failureOf(report(user(client), "project", project)))?.code).toBe("P0002"); // own project
    expect((await failureOf(report(user(dev), "profile", dev)))?.code).toBe("P0002"); // self
    expect((await failureOf(report(user(dev2), "proposal", proposal)))?.code).toBe("P0002"); // not the owner
    const conv = (await val<{ id: string }>(user(dev), "select public.start_conversation($1) as id", [proposal])).id;
    const msg = (await val<{ id: string }>(user(dev), "select public.send_message($1, 'segredo') as id", [conv])).id;
    expect((await failureOf(report(user(dev2), "message", msg)))?.code).toBe("P0002"); // not a party
    expect((await failureOf(report(user(dev), "message", msg)))?.code).toBe("P0002"); // own message
  });
  it("the same open report is not duplicated, and visitors cannot report", async () => {
    const project = await publishedProject();
    await report(user(dev), "project", project);
    expect((await failureOf(report(user(dev), "project", project)))?.code).toBe("23505");
    expect((await failureOf(report(ANON, "project", project)))?.code).toBe("42501");
  });
  it("the reporter and staff read reports; others do not", async () => {
    const project = await publishedProject();
    const { id } = (await report(user(dev), "project", project)).rows[0] as { id: string };
    const count = async (who: Who) => (await call(who, "select 1 from public.reports where id = $1", [id])).rows.length;
    expect(await count(user(dev))).toBe(1);
    expect(await count(user(mod, "aal2"))).toBe(1);
    expect(await count(user(dev2))).toBe(0);
    expect(await count(user(client))).toBe(0);
    expect(await count(user(mod, "aal1"))).toBe(0); // staff without 2FA
  });
});

describe("moderation actions (D-51)", () => {
  it("staff with 2FA dismiss or resolve, with a note, and it is audited", async () => {
    const project = await publishedProject();
    const { id } = (await report(user(dev), "project", project)).rows[0] as { id: string };
    expect((await failureOf(resolve(user(mod, "aal2"), id, "dismiss", "curto")))?.code).toBe("23514");
    await resolve(user(mod, "aal2"), id, "dismiss");
    const row = (await db.query<{ status: string; resolved_by: string }>("select status, resolved_by from public.reports where id = $1", [id])).rows[0];
    expect(row).toMatchObject({ status: "dismissed", resolved_by: mod });
    const audit = await db.query("select 1 from public.audit_log where action = 'report.dismiss' and target_id = $1", [id]);
    expect(audit.rows).toHaveLength(1);
    expect((await failureOf(resolve(user(mod, "aal2"), id, "resolve")))?.code).toBe("55000");
  });
  it("normal users and staff without 2FA cannot resolve", async () => {
    const project = await publishedProject();
    const { id } = (await report(user(dev), "project", project)).rows[0] as { id: string };
    expect((await failureOf(resolve(user(dev), id, "resolve")))?.code).toBe("42501");
    expect((await failureOf(resolve(user(mod, "aal1"), id, "resolve")))?.code).toBe("42501");
  });
  it("hide_comment hides it for everyone, and only fits comment reports", async () => {
    const project = await publishedProject();
    const c = await comment(project, dev2, "Comentário ofensivo aqui.");
    const { id } = (await report(user(client), "comment", c, "abuse")).rows[0] as { id: string };
    await resolve(user(mod, "aal2"), id, "hide_comment");
    expect((await call(user(dev), "select 1 from public.project_comments where id = $1", [c])).rows).toHaveLength(0);
    expect((await call(user(dev2), "select 1 from public.project_comments where id = $1", [c])).rows).toHaveLength(0);

    const other = (await report(user(dev), "project", project)).rows[0] as { id: string };
    expect((await failureOf(resolve(user(mod, "aal2"), other.id, "hide_comment")))?.code).toBe("55000");
  });
  it("takedown_project cancels it and withdraws proposals, unless a contract is active", async () => {
    const { project, proposal } = await propose();
    const { id } = (await report(user(dev2), "project", project, "fraud")).rows[0] as { id: string };
    await resolve(user(mod, "aal2"), id, "takedown_project");
    expect(await statusOfProject(project)).toBe("cancelled");
    expect((await db.query<{ status: string }>("select status from public.proposals where id = $1", [proposal])).rows[0].status).toBe("withdrawn");

    const hired = await propose(dev, await publishedProject());
    await call(user(client), "select public.accept_proposal($1)", [hired.proposal]);
    const r2 = (await report(user(dev2), "project", hired.project)).rows[0] as { id: string };
    expect((await failureOf(resolve(user(mod, "aal2"), r2.id, "takedown_project")))?.code).toBe("55000");
  });
  it("the administrator reads the audit log; the moderator does not", async () => {
    const project = await publishedProject();
    const { id } = (await report(user(dev), "project", project)).rows[0] as { id: string };
    await resolve(user(mod, "aal2"), id, "resolve");
    const rows = async (who: Who) => (await call(who, "select 1 from public.audit_log where action = 'report.resolve'")).rows.length;
    expect(await rows(user(admin, "aal2"))).toBeGreaterThan(0);
    expect(await rows(user(mod, "aal2"))).toBe(0);
  });
});

describe("chat (D-52, D-53)", () => {
  it("the owner and the proposal author chat; others cannot see anything", async () => {
    const { proposal } = await propose();
    const conv = (await val<{ id: string }>(user(client), "select public.start_conversation($1) as id", [proposal])).id;
    expect((await val<{ id: string }>(user(dev), "select public.start_conversation($1) as id", [proposal])).id).toBe(conv);
    await call(user(client), "select public.send_message($1, 'Olá! Pode me contar mais?')", [conv]);
    await call(user(dev), "select public.send_message($1, 'Claro, vamos conversar.')", [conv]);

    const count = async (who: Who) => (await call(who, "select 1 from public.messages where conversation_id = $1", [conv])).rows.length;
    expect(await count(user(client))).toBe(2);
    expect(await count(user(dev))).toBe(2);
    expect(await count(user(dev2))).toBe(0);
    expect(await count(user(other))).toBe(0);
    expect(await count(user(mod, "aal2"))).toBe(0);
    expect((await failureOf(call(ANON, "select 1 from public.messages")))?.code).toBe("42501");
  });
  it("strangers cannot start or write in a conversation", async () => {
    const { proposal } = await propose();
    expect((await failureOf(call(user(dev2), "select public.start_conversation($1)", [proposal])))?.code).toBe("P0002");
    expect((await failureOf(call(user(other), "select public.start_conversation($1)", [proposal])))?.code).toBe("P0002");
    const conv = (await val<{ id: string }>(user(client), "select public.start_conversation($1) as id", [proposal])).id;
    expect((await failureOf(call(user(dev2), "select public.send_message($1, 'intruso')", [conv])))?.code).toBe("P0002");
  });
  it("validates the message and rate-limits", async () => {
    const talker = await addUser(db, { email: `talk${Date.now()}@example.com`, role: "developer" });
    const { proposal } = await propose(talker);
    const conv = (await val<{ id: string }>(user(talker), "select public.start_conversation($1) as id", [proposal])).id;
    expect((await failureOf(call(user(talker), "select public.send_message($1, '  ')", [conv])))?.code).toBe("23514");
    expect((await failureOf(call(user(talker), "select public.send_message($1, $2)", [conv, "a".repeat(2001)])))?.code).toBe("23514");
    for (let i = 0; i < 20; i++) await call(user(talker), "select public.send_message($1, 'mensagem')", [conv]);
    expect((await failureOf(call(user(talker), "select public.send_message($1, 'mais')", [conv])))?.code).toBe("54000");
  });
  it("closes when the proposal is withdrawn or rejected", async () => {
    const { proposal } = await propose();
    const conv = (await val<{ id: string }>(user(dev), "select public.start_conversation($1) as id", [proposal])).id;
    await call(user(client), "select public.reject_proposal($1)", [proposal]);
    expect((await failureOf(call(user(dev), "select public.send_message($1, 'ainda aí?')", [conv])))?.code).toBe("55000");
    // messages stay readable by the two parties
    expect((await call(user(dev), "select 1 from public.conversations where id = $1", [conv])).rows).toHaveLength(1);
  });
  it("staff read a chat only through an open report about one of its messages, and it is audited", async () => {
    const { proposal } = await propose();
    const conv = (await val<{ id: string }>(user(dev), "select public.start_conversation($1) as id", [proposal])).id;
    await call(user(dev), "select public.send_message($1, 'Mande o pagamento por fora, rápido.')", [conv]);
    const msg = (await db.query<{ id: string }>("select id from public.messages where conversation_id = $1", [conv])).rows[0].id;
    const { id: reportId } = (await report(user(client), "message", msg, "fraud")).rows[0] as { id: string };

    const read = await call(user(mod, "aal2"), "select * from public.staff_read_reported_conversation($1)", [reportId]);
    expect(read.rows).toHaveLength(1);
    const audit = await db.query("select 1 from public.audit_log where action = 'conversation.read' and target_id = $1", [reportId]);
    expect(audit.rows).toHaveLength(1);

    expect((await failureOf(call(user(mod, "aal1"), "select * from public.staff_read_reported_conversation($1)", [reportId])))?.code).toBe("42501");
    expect((await failureOf(call(user(dev), "select * from public.staff_read_reported_conversation($1)", [reportId])))?.code).toBe("42501");

    await resolve(user(mod, "aal2"), reportId, "resolve");
    // once the report is closed the moderator loses access
    expect((await failureOf(call(user(mod, "aal2"), "select * from public.staff_read_reported_conversation($1)", [reportId])))?.code).toBe("P0002");
  });
  it("nobody writes chat tables directly", async () => {
    const { proposal } = await propose();
    const conv = (await val<{ id: string }>(user(dev), "select public.start_conversation($1) as id", [proposal])).id;
    expect((await failureOf(call(user(dev), "insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'x')", [conv, dev])))?.code).toBe("42501");
    expect((await failureOf(call(user(dev), "delete from public.messages")))?.code).toBe("42501");
  });
});

void MOD;
