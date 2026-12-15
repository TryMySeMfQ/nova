// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, makeStaff, newDb, user } from "./harness";

// Intermediate report statuses (issue #16, D-111): an informational field next to the D-51 status.
let db: Db;
let client: string;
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
  dev = await addUser(db, { email: "dev@example.com", role: "developer", name: "Dev" });
  dev2 = await addUser(db, { email: "dev2@example.com", role: "developer", name: "Dev Dois" });
  mod = await addUser(db, { email: "mod@example.com", role: "client", name: "Moderadora" });
  admin = await addUser(db, { email: "admin@example.com", role: "client", name: "Admin" });
  await makeStaff(db, mod, "moderator");
  await makeStaff(db, admin, "administrator");
}, 60_000);

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));
const val = async <T>(who: Who, sql: string, params: unknown[] = []) => (await call(who, sql, params)).rows[0] as T;

async function publishedProject() {
  const id = (await val<{ id: string }>(user(client),
    "select public.create_project('Projeto para testes','Descrição longa o bastante para o projeto de testes.',100000,200000,null::text,1) as id")).id;
  await call(user(client), "select public.submit_project($1)", [id]);
  await call(user(mod, "aal2"), "select public.review_project($1, true, null::text)", [id]);
  return id;
}
const openReport = async (reason = "spam", reporter = dev2) => {
  const project = await publishedProject();
  return (await val<{ id: string }>(user(reporter),
    "select public.create_report('project'::public.report_target, $1, $2::public.report_reason, null::text) as id", [project, reason])).id;
};
const triage = (who: Who, id: string, value: string | null) =>
  call(who, "select public.set_report_triage($1, $2::text)", [id, value]);
const row = async (id: string) =>
  (await db.query<{ status: string; triage: string | null }>("select status, triage from public.reports where id = $1", [id])).rows[0];
const auditOf = async (id: string) =>
  (await db.query<{ actor_id: string; details: { from: string | null; to: string | null } }>(
    "select actor_id, details from public.audit_log where action = 'report.triage' and target_id = $1 order by id", [id])).rows;

describe("setting the triage status", () => {
  it("a new report has no triage and is open", async () => {
    const id = await openReport();
    expect(await row(id)).toEqual({ status: "open", triage: null });
  });

  it("staff with a 2FA session moves it through the three statuses, and the report stays open", async () => {
    const id = await openReport();
    for (const value of ["in_review", "awaiting_info", "forwarded"]) {
      await triage(user(mod, "aal2"), id, value);
      expect(await row(id)).toEqual({ status: "open", triage: value });
    }
  });

  it("can go back to 'not triaged'", async () => {
    const id = await openReport();
    await triage(user(mod, "aal2"), id, "in_review");
    await triage(user(mod, "aal2"), id, null);
    expect((await row(id)).triage).toBeNull();
  });

  it("an administrator can do it too", async () => {
    const id = await openReport();
    await triage(user(admin, "aal2"), id, "forwarded");
    expect((await row(id)).triage).toBe("forwarded");
  });

  it("every change is audited with who, from and to; a repeat is not", async () => {
    const id = await openReport();
    await triage(user(mod, "aal2"), id, "in_review");
    await triage(user(mod, "aal2"), id, "in_review"); // same value: no write, no entry
    await triage(user(mod, "aal2"), id, "awaiting_info");
    const audit = await auditOf(id);
    expect(audit).toHaveLength(2);
    expect(audit.map((entry) => entry.actor_id)).toEqual([mod, mod]);
    expect(audit.map((entry) => entry.details)).toEqual([
      { from: null, to: "in_review" },
      { from: "in_review", to: "awaiting_info" },
    ]);
  });
});

describe("who can set it", () => {
  it("not staff without a 2FA session, not ordinary users, not visitors", async () => {
    const id = await openReport();
    expect((await failureOf(triage(user(mod, "aal1"), id, "in_review")))?.code).toBe("42501");
    expect((await failureOf(triage(user(dev), id, "in_review")))?.code).toBe("42501");
    expect((await failureOf(triage(user(dev2), id, "in_review")))?.code).toBe("42501"); // the reporter either
    expect((await failureOf(triage(ANON, id, "in_review")))?.code).toBe("42501");
    expect((await row(id)).triage).toBeNull();
  });

  it("nobody writes the column directly", async () => {
    const id = await openReport();
    for (const who of [user(mod, "aal2"), user(dev2), user(admin, "aal2")]) {
      expect((await failureOf(call(who, "update public.reports set triage = 'forwarded' where id = $1", [id])))?.code).toBe("42501");
    }
  });

  it("only the three known statuses", async () => {
    const id = await openReport();
    expect((await failureOf(triage(user(mod, "aal2"), id, "urgent")))?.code).toBe("23514");
    expect((await failureOf(triage(user(mod, "aal2"), id, "")))?.code).toBe("23514");
  });

  it("an unknown report is not found", async () => {
    expect((await failureOf(triage(user(mod, "aal2"), "00000000-0000-4000-8000-0000000000aa", "in_review")))?.code).toBe("P0002");
  });

  it("a decided report cannot be triaged any more", async () => {
    const id = await openReport();
    await triage(user(mod, "aal2"), id, "in_review");
    await call(user(mod, "aal2"), "select public.resolve_report($1, 'dismiss', $2::text)", [id, "Nota de moderação válida."]);
    expect((await failureOf(triage(user(mod, "aal2"), id, "forwarded")))?.code).toBe("55000");
    expect(await row(id)).toEqual({ status: "dismissed", triage: "in_review" }); // kept as history
  });
});

describe("D-51 and what depends on 'open' do not change", () => {
  it("the final decision works from any triage status, and still needs the note", async () => {
    const id = await openReport();
    await triage(user(mod, "aal2"), id, "awaiting_info");
    expect((await failureOf(call(user(mod, "aal2"), "select public.resolve_report($1, 'resolve', $2::text)", [id, "curta"])))?.code).toBe("23514");
    await call(user(mod, "aal2"), "select public.resolve_report($1, 'resolve', $2::text)", [id, "Nota de moderação válida."]);
    expect((await row(id)).status).toBe("resolved");
  });

  it("still one open report per reporter and target, even when triaged", async () => {
    const project = await publishedProject();
    const create = () =>
      call(user(dev2), "select public.create_report('project'::public.report_target, $1, 'fraud'::public.report_reason, null::text)", [project]);
    await create();
    const id = (await db.query<{ id: string }>("select id from public.reports where target_id = $1", [project])).rows[0].id;
    await triage(user(mod, "aal2"), id, "in_review");
    expect((await failureOf(create()))?.code).toBe("23505");
  });

  it("nothing is sent to the reporter when the triage changes", async () => {
    const id = await openReport("fraud");
    const notes = async () =>
      (await db.query("select 1 from public.notifications where user_id = $1", [dev2])).rows.length;
    const before = await notes();
    await triage(user(mod, "aal2"), id, "in_review");
    await triage(user(mod, "aal2"), id, "forwarded");
    expect(await notes()).toBe(before);
  });

  it("a triaged report about a chat message can still be read by staff (D-53), audited as before", async () => {
    const project = await publishedProject();
    const proposal = (await val<{ id: string }>(user(dev), "select public.send_proposal($1, $2::text) as id", [project, MESSAGE])).id;
    const conversation = (await val<{ id: string }>(user(client), "select public.start_conversation($1) as id", [proposal])).id;
    const message = (await val<{ id: string }>(user(dev), "select public.send_message($1, $2::text) as id", [conversation, "Mande o pagamento por fora, rápido."])).id;
    const report = (await val<{ id: string }>(user(client),
      "select public.create_report('message'::public.report_target, $1, 'abuse'::public.report_reason, null::text) as id", [message])).id;
    await triage(user(mod, "aal2"), report, "in_review");
    const read = await call(user(mod, "aal2"), "select * from public.staff_read_reported_conversation($1)", [report]);
    expect(read.rows).toHaveLength(1);
    const audit = await db.query("select 1 from public.audit_log where action = 'conversation.read' and target_id = $1", [report]);
    expect(audit.rows).toHaveLength(1);
  });
});
