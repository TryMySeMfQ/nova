// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, makeStaff, newDb, user } from "./harness";

let db: Db;
let c1: string; // owner
let c2: string; // another company
let dev: string; // public developer
let devPrivate: string;
let lead: string; // leads a public team
let other: string;
let mod: string;
let team: string;
let teamPrivate: string;
let project: string;
let draft: string;

type Who = Parameters<typeof as>[1];
const ANON: Who = { role: "anon" };
const DESCRIPTION = "Equipe de desenvolvimento web focada em acessibilidade e entregas pequenas.";

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));
const create = async (owner: string, title: string) =>
  (await as(db, user(owner), async (d) =>
    (await d.query<{ id: string }>("select public.create_project($1::text,'Preciso de um aplicativo web simples para controlar estoque.',150000,300000,'Pagamento combinado entre as partes.',1::int) as id", [title])).rows[0].id,
  ));

beforeAll(async () => {
  db = await newDb();
  c1 = await addUser(db, { email: "c1@example.com", role: "client", name: "Empresa Um" });
  c2 = await addUser(db, { email: "c2@example.com", role: "client", name: "Empresa Dois" });
  dev = await addUser(db, { email: "d@example.com", role: "developer", name: "Dev Público" });
  devPrivate = await addUser(db, { email: "p@example.com", role: "developer", name: "Dev Privado" });
  lead = await addUser(db, { email: "l@example.com", role: "developer", name: "Líder" });
  other = await addUser(db, { email: "o@example.com", role: "developer", name: "Outro Dev" });
  mod = await addUser(db, { email: "m@example.com", role: "client", name: "Moderadora" });
  await makeStaff(db, mod, "moderator");
  await db.query("update public.profiles set is_public = false where id = $1", [devPrivate]);

  const mk = async (name: string) =>
    ((await call(user(lead), "select public.create_team($1::text) as id", [name])).rows[0] as { id: string }).id;
  team = await mk("Equipe Pública");
  teamPrivate = await mk("Equipe Privada");
  await call(user(lead), "select public.update_team_profile($1,$2::text,null::text[],null::text,null::text,null::text,true)", [team, DESCRIPTION]);

  project = await create(c1, "Aplicativo de gestão");
  await call(user(c1), "select public.submit_project($1)", [project]);
  await call(user(mod, "aal2"), "select public.review_project($1, true, null::text)", [project]);
  draft = await create(c1, "Projeto ainda em rascunho");
}, 60_000);

const invite = (who: Who, proj: string, kind: string, target: string, msg: string | null = null) =>
  call(who, "select public.invite_to_project($1, $2::text, $3, $4::text)", [proj, kind, target, msg]);
const rows = async (sql = "select * from public.project_invitations") => (await db.query(sql)).rows as Record<string, unknown>[];
const mine = async (who: Who) => (await call(who, "select * from public.list_my_project_invitations()")).rows as Record<string, unknown>[];

describe("invite_to_project", () => {
  it("lets the owner invite a public developer and a public team, and notifies the right person", async () => {
    expect(await failureOf(invite(user(c1), project, "developer", dev, "Gostei do seu perfil."))).toBeNull();
    expect(await failureOf(invite(user(c1), project, "team", team))).toBeNull();
    const notified = (await rows("select user_id, kind, link from public.notifications where kind = 'project_invitation'")).map((n) => n.user_id).sort();
    expect(notified).toEqual([dev, lead].sort()); // a team invitation goes to its leader
  });

  it("refuses a second pending invitation for the same project and target", async () => {
    expect(await failureOf(invite(user(c1), project, "developer", dev))).not.toBeNull();
    expect((await rows()).length).toBe(2);
  });

  it("refuses private targets, unknown targets and bad kinds", async () => {
    expect(await failureOf(invite(user(c1), project, "developer", devPrivate))).not.toBeNull();
    expect(await failureOf(invite(user(c1), project, "developer", c2))).not.toBeNull();
    expect(await failureOf(invite(user(c1), project, "team", teamPrivate))).not.toBeNull();
    expect(await failureOf(invite(user(c1), project, "team", "00000000-0000-4000-8000-000000000000"))).not.toBeNull();
    expect(await failureOf(invite(user(c1), project, "company", dev))).not.toBeNull();
  });

  it("refuses a project that is not the caller's or not published", async () => {
    expect(await failureOf(invite(user(c2), project, "developer", other))).not.toBeNull();
    expect(await failureOf(invite(user(c1), draft, "developer", other))).not.toBeNull();
  });

  it("is for companies only", async () => {
    expect(await failureOf(invite(user(dev), project, "developer", other))).not.toBeNull();
    expect(await failureOf(invite(ANON, project, "developer", other))).not.toBeNull();
  });

  it("validates the message length", async () => {
    expect(await failureOf(invite(user(c1), project, "developer", other, "x"))).not.toBeNull();
    expect(await failureOf(invite(user(c1), project, "developer", other, "x".repeat(501)))).not.toBeNull();
    expect(await failureOf(invite(user(c1), project, "developer", other, "   "))).toBeNull(); // blank means no message
  });
});

describe("answering", () => {
  it("shows a developer only their own, and the team leader the team's", async () => {
    expect((await mine(user(dev))).map((r) => r.project_title)).toEqual(["Aplicativo de gestão"]);
    const leaderRows = await mine(user(lead));
    expect(leaderRows).toHaveLength(1);
    expect(leaderRows[0]).toMatchObject({ target_kind: "team", team_name: "Equipe Pública", company_name: "Empresa Um" });
    expect((await mine(user(devPrivate)))).toEqual([]);
  });

  it("does not let someone else answer, nor a company", async () => {
    const id = (await mine(user(dev)))[0].id as string;
    expect(await failureOf(call(user(other), "select public.respond_to_project_invitation($1, true)", [id]))).not.toBeNull();
    expect(await failureOf(call(user(c1), "select public.respond_to_project_invitation($1, true)", [id]))).not.toBeNull();
  });

  it("accepts as the developer and notifies the company, without creating a proposal or contract", async () => {
    const id = (await mine(user(dev)))[0].id as string;
    expect(await failureOf(call(user(dev), "select public.respond_to_project_invitation($1, true)", [id]))).toBeNull();
    expect((await mine(user(dev)))[0].status).toBe("accepted");
    expect((await rows("select 1 from public.notifications where user_id = '" + c1 + "' and kind = 'project_invitation_accepted'")).length).toBe(1);
    expect((await rows("select 1 from public.proposals")).length).toBe(0);
    expect((await rows("select 1 from public.contracts")).length).toBe(0);
    // Answered once: a second answer finds nothing pending.
    expect(await failureOf(call(user(dev), "select public.respond_to_project_invitation($1, false)", [id]))).not.toBeNull();
  });

  it("lets the team leader decline", async () => {
    const id = (await mine(user(lead)))[0].id as string;
    expect(await failureOf(call(user(lead), "select public.respond_to_project_invitation($1, false)", [id]))).toBeNull();
    expect((await mine(user(lead)))[0].status).toBe("declined");
  });

  it("allows a new invitation after the old one was answered", async () => {
    expect(await failureOf(invite(user(c1), project, "developer", dev))).toBeNull();
  });
});

describe("cancelling and privacy", () => {
  it("lists a project's invitations, with names, for its owner only", async () => {
    const list = (await call(user(c1), "select * from public.list_project_invitations($1)", [project])).rows as { target_name: string }[];
    expect(list.map((r) => r.target_name)).toEqual(expect.arrayContaining(["Dev Público", "Equipe Pública"]));
    expect((await call(user(c2), "select * from public.list_project_invitations($1)", [project])).rows).toEqual([]);
    expect((await call(user(dev), "select * from public.list_project_invitations($1)", [project])).rows).toEqual([]);
  });

  it("lets only the owner cancel a pending invitation", async () => {
    const id = (await mine(user(dev))).find((r) => r.status === "pending")!.id as string;
    expect(await failureOf(call(user(c2), "select public.cancel_project_invitation($1)", [id]))).not.toBeNull();
    expect(await failureOf(call(user(dev), "select public.cancel_project_invitation($1)", [id]))).not.toBeNull();
    expect(await failureOf(call(user(c1), "select public.cancel_project_invitation($1)", [id]))).toBeNull();
    expect(await failureOf(call(user(c1), "select public.cancel_project_invitation($1)", [id]))).not.toBeNull();
  });

  it("is readable only by the owner, and never writable directly", async () => {
    expect((await call(user(c1), "select * from public.project_invitations")).rows.length).toBeGreaterThan(0);
    expect((await call(user(c2), "select * from public.project_invitations")).rows).toEqual([]);
    expect((await call(user(dev), "select * from public.project_invitations")).rows).toEqual([]);
    expect(await failureOf(call(user(c1), "update public.project_invitations set status = 'accepted'"))).not.toBeNull();
    expect(await failureOf(call(user(c1), "insert into public.project_invitations (project_id, owner_id, target_kind, target_id) values ($1,$2,'developer',$3)", [project, c1, other]))).not.toBeNull();
  });

  it("limits pending invitations per project to 20", async () => {
    const extra = await Promise.all(Array.from({ length: 25 }, (_, i) => addUser(db, { email: `x${i}@example.com`, role: "developer", name: `Extra ${i}` })));
    let refused = 0;
    for (const id of extra) if (await failureOf(invite(user(c1), project, "developer", id))) refused += 1;
    expect(refused).toBeGreaterThan(0);
    const pending = (await rows("select 1 from public.project_invitations where status = 'pending'")).length;
    expect(pending).toBe(20);
  }, 60_000);
});
