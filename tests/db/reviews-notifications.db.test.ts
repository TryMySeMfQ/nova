// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, makeStaff, newDb, user } from "./harness";

let db: Db;
let client: string;
let client2: string;
let dev: string;
let dev2: string;
let mod: string;

type Who = Parameters<typeof as>[1];
const ANON: Who = { role: "anon" };
const MESSAGE = "Tenho experiência com o assunto e posso entregar em duas semanas.";

beforeAll(async () => {
  db = await newDb();
  client = await addUser(db, { email: "c@example.com", role: "client", name: "Contratante" });
  client2 = await addUser(db, { email: "c2@example.com", role: "client", name: "Contratante Dois" });
  dev = await addUser(db, { email: "d@example.com", role: "developer", name: "Dev" });
  dev2 = await addUser(db, { email: "d2@example.com", role: "developer", name: "Dev Dois" });
  mod = await addUser(db, { email: "m@example.com", role: "client", name: "Moderadora" });
  await makeStaff(db, mod, "moderator");
}, 60_000);

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));
const val = async <T>(who: Who, sql: string, params: unknown[] = []) => (await call(who, sql, params)).rows[0] as T;

async function publishedProject(owner = client) {
  const id = (await val<{ id: string }>(user(owner),
    "select public.create_project('Projeto para testes','Descrição longa o bastante para o projeto de testes.',100000,200000,null::text,1) as id")).id;
  await call(user(owner), "select public.submit_project($1)", [id]);
  await call(user(mod, "aal2"), "select public.review_project($1, true, null::text)", [id]);
  return id;
}
const propose = async (d: string, project: string) =>
  (await val<{ id: string }>(user(d), "select public.send_proposal($1, $2::text) as id", [project, MESSAGE])).id;

/** A project with a contract between `client` and `dev`; completed when `complete` is true. */
async function contract(complete: boolean, owner = client, d = dev) {
  const project = await publishedProject(owner);
  const proposal = await propose(d, project);
  const id = (await val<{ id: string }>(user(owner), "select public.accept_proposal($1) as id", [proposal])).id;
  if (complete) {
    await call(user(owner), "select public.confirm_completion($1)", [id]);
    await call(user(d), "select public.confirm_completion($1)", [id]);
  }
  return { project, proposal, contract: id };
}

const review = (who: string, c: string, reviewee: string, rating = 5, comment: string | null = "Trabalho excelente.") =>
  call(user(who), "select public.submit_review($1, $2, $3::int, $4::text) as id", [c, reviewee, rating, comment]);
const notifications = async (who: string) =>
  (await call(user(who), "select kind, title, body, link, read_at from public.notifications order by created_at, id")).rows as {
    kind: string; title: string; body: string | null; link: string; read_at: string | null;
  }[];
const kinds = async (who: string) => (await notifications(who)).map((n) => n.kind);

describe("reviews: who can review and when", () => {
  it("is refused while the contract is still active", async () => {
    const { contract: c } = await contract(false);
    expect((await failureOf(review(client, c, dev)))?.message).toMatch(/contract_not_completed/);
  });

  it("the contractor reviews the developer and the developer reviews the contractor", async () => {
    const { contract: c } = await contract(true);
    expect((await failureOf(review(client, c, dev)))).toBeNull();
    expect((await failureOf(review(dev, c, client, 4, null)))).toBeNull();
  });

  it("a second review of the same person is refused", async () => {
    const { contract: c } = await contract(true);
    await review(client, c, dev);
    expect((await failureOf(review(client, c, dev)))?.message).toMatch(/already_reviewed/);
  });

  it("strangers, wrong reviewees and bad ratings are refused", async () => {
    const { contract: c } = await contract(true);
    expect((await failureOf(review(client2, c, dev)))?.message).toMatch(/contract_not_found/);
    expect((await failureOf(review(dev2, c, client)))?.message).toMatch(/contract_not_found/);
    expect((await failureOf(review(client, c, dev2)))?.code).toBe("42501");
    expect((await failureOf(review(dev, c, dev2)))?.code).toBe("42501");
    expect((await failureOf(review(client, c, client)))?.code).toBe("42501");
    expect((await failureOf(review(client, c, dev, 0)))?.message).toMatch(/invalid_rating/);
    expect((await failureOf(review(client, c, dev, 6)))?.message).toMatch(/invalid_rating/);
    expect((await failureOf(review(client, c, dev, 5, "x".repeat(1001))))).not.toBeNull();
  });

  it("a cancelled contract cannot be reviewed", async () => {
    const { contract: c } = await contract(false);
    await call(user(client), "select public.cancel_contract($1, $2::text)", [c, "Motivo de cancelamento válido."]);
    expect((await failureOf(review(client, c, dev)))?.message).toMatch(/contract_not_completed/);
  });

  it("is refused after the 14-day window", async () => {
    const { contract: c } = await contract(true);
    await db.query("update public.contracts set completed_at = now() - interval '15 days' where id = $1", [c]);
    expect((await failureOf(review(client, c, dev)))?.message).toMatch(/review_window_closed/);
  });

  it("visitors cannot submit reviews", async () => {
    const { contract: c } = await contract(true);
    expect((await failureOf(call(ANON, "select public.submit_review($1, $2, 5, null::text)", [c, dev])))?.code).toBe("42501");
  });
});

describe("reviews: simultaneous publication", () => {
  it("stays private to the author until the other side reviews too", async () => {
    const { contract: c } = await contract(true);
    await review(client, c, dev, 5, "Muito bom.");
    const mine = await call(user(client), "select id from public.reviews where contract_id = $1", [c]);
    expect(mine.rows).toHaveLength(1);
    expect((await call(user(dev), "select id from public.reviews where contract_id = $1", [c])).rows).toHaveLength(0);
    expect((await call(ANON, "select id from public.reviews where contract_id = $1", [c])).rows).toHaveLength(0);

    await review(dev, c, client, 4, "Cliente atencioso.");
    // Both reviews are now published: each side sees the one they wrote and the one they received.
    expect((await call(user(dev), "select id from public.reviews where contract_id = $1", [c])).rows).toHaveLength(2);
    expect((await call(user(client), "select id from public.reviews where contract_id = $1", [c])).rows).toHaveLength(2);
  });

  it("becomes visible when the window ends, even if the other side never reviewed", async () => {
    const { contract: c } = await contract(true);
    await review(client, c, dev, 3, "Ok.");
    expect((await call(user(dev), "select id from public.reviews where contract_id = $1", [c])).rows).toHaveLength(0);
    await db.query("update public.contracts set completed_at = now() - interval '15 days' where id = $1", [c]);
    expect((await call(user(dev), "select id from public.reviews where contract_id = $1", [c])).rows).toHaveLength(1);
  });

  it("public reviews of a public developer appear for visitors; private profiles stay private", async () => {
    const { contract: c } = await contract(true);
    await review(client, c, dev, 5, "Entrega impecável.");
    await review(dev, c, client, 5, null);
    const visible = await call(ANON, "select rating, comment from public.reviews where reviewee_id = $1", [dev]);
    expect(visible.rows.length).toBeGreaterThan(0);
    expect((await call(ANON, "select id from public.reviews where reviewee_id = $1", [client])).rows).toHaveLength(0);

    await db.query("update public.profiles set is_public = false where id = $1", [dev]);
    expect((await call(ANON, "select id from public.reviews where reviewee_id = $1", [dev])).rows).toHaveLength(0);
    await db.query("update public.profiles set is_public = true where id = $1", [dev]);
  });

  it("nobody can write reviews directly", async () => {
    const { contract: c } = await contract(true);
    expect((await failureOf(call(user(client), "insert into public.reviews (contract_id, reviewer_id, reviewee_id, rating) values ($1,$2,$3,5)", [c, client, dev])))?.code).toBe("42501");
    expect((await failureOf(call(user(client), "update public.reviews set rating = 5")))?.code).toBe("42501");
  });
});

describe("reviews: rating summary", () => {
  it("counts only published, visible reviews of public developers", async () => {
    const d = await addUser(db, { email: "avg@example.com", role: "developer", name: "Dev Média" });
    const a = await contract(true, client, d);
    const b = await contract(true, client2, d);
    await review(client, a.contract, d, 5);
    await review(client2, b.contract, d, 2);
    // Neither is published yet (the developer has not reviewed back, window still open).
    expect((await val<{ total: number }>(ANON, "select * from public.developer_rating($1)", [d])).total).toBe(0);
    await review(d, a.contract, client);
    await review(d, b.contract, client2);
    const r = await val<{ average: string; total: number }>(ANON, "select * from public.developer_rating($1)", [d]);
    expect(r.total).toBe(2);
    expect(Number(r.average)).toBe(3.5);
    // Not for private profiles or for contractors.
    expect((await val<{ total: number }>(ANON, "select * from public.developer_rating($1)", [client])).total).toBe(0);
  });
});

describe("reviews: reports and moderation", () => {
  async function publishedReview() {
    const { contract: c } = await contract(true);
    const id = (await review(client, c, dev, 1, "Texto ofensivo de exemplo.")).rows[0] as { id: string };
    await review(dev, c, client, 5, null);
    return { c, id: id.id };
  }

  it("the reviewed person can report it and staff can hide it", async () => {
    const { id } = await publishedReview();
    const rep = await val<{ id: string }>(user(dev), "select public.create_report('review', $1, 'abuse', null::text) as id", [id]);
    await call(user(mod, "aal2"), "select public.resolve_report($1, 'hide_review', $2::text)", [rep.id, "Conteúdo ofensivo removido."]);
    expect((await call(user(dev), "select id from public.reviews where id = $1", [id])).rows).toHaveLength(0);
    expect((await call(user(client), "select id from public.reviews where id = $1", [id])).rows).toHaveLength(1);
    const audit = await db.query("select action from public.audit_log where action = 'report.hide_review'");
    expect(audit.rows).toHaveLength(1);
  });

  it("only the reviewed person can report, and only once it is published", async () => {
    const { contract: c } = await contract(true);
    const r = (await review(client, c, dev)).rows[0] as { id: string };
    // Not published yet: the developer cannot see or report it.
    expect((await failureOf(call(user(dev), "select public.create_report('review', $1, 'abuse', null::text)", [r.id])))?.message).toMatch(/target_not_found/);
    await review(dev, c, client);
    expect((await failureOf(call(user(client2), "select public.create_report('review', $1, 'abuse', null::text)", [r.id])))?.message).toMatch(/target_not_found/);
    expect((await failureOf(call(user(client), "select public.create_report('review', $1, 'abuse', null::text)", [r.id])))?.message).toMatch(/target_not_found/);
    expect((await failureOf(call(user(dev), "select public.create_report('review', $1, 'abuse', null::text)", [r.id])))).toBeNull();
  });

  it("hide_review only works on a review report", async () => {
    const proj = await publishedProject();
    const rep = await val<{ id: string }>(user(dev), "select public.create_report('project', $1, 'spam', null::text) as id", [proj]);
    expect((await failureOf(call(user(mod, "aal2"), "select public.resolve_report($1, 'hide_review', $2::text)", [rep.id, "Nota de moderação válida."])))?.message).toMatch(/invalid_state/);
  });
});

describe("notifications", () => {
  it("a proposal notifies the project owner, not the author", async () => {
    const owner = await addUser(db, { email: "n1@example.com", role: "client", name: "Dona" });
    const d = await addUser(db, { email: "n2@example.com", role: "developer", name: "Pessoa Dev" });
    const project = await publishedProject(owner);
    await propose(d, project);
    const mine = await notifications(owner);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ kind: "proposal_received", link: `/meus-projetos/${project}`, read_at: null });
    expect(mine[0].body).toBe("Projeto para testes");
    expect(await notifications(d)).toHaveLength(0);
  });

  it("shortlisting, accepting and rejecting notify the developer", async () => {
    const owner = await addUser(db, { email: "n3@example.com", role: "client", name: "Dona Dois" });
    const d1 = await addUser(db, { email: "n4@example.com", role: "developer", name: "Dev A" });
    const d2 = await addUser(db, { email: "n5@example.com", role: "developer", name: "Dev B" });
    const project = await publishedProject(owner);
    const p1 = await propose(d1, project);
    const p2 = await propose(d2, project);
    await call(user(owner), "select public.shortlist_proposal($1)", [p1]);
    await call(user(owner), "select public.accept_proposal($1)", [p1]);
    expect(await kinds(d1)).toEqual(["proposal_shortlisted", "proposal_accepted"]);
    expect((await notifications(d1))[1].link).toBe("/contratacoes");
    // The leftover proposal is rejected when the slot fills.
    expect(await kinds(d2)).toEqual(["proposal_rejected"]);
    void p2;
  });

  it("confirming, completing and cancelling reach the other side", async () => {
    const owner = await addUser(db, { email: "n6@example.com", role: "client", name: "Dona Três" });
    const d = await addUser(db, { email: "n7@example.com", role: "developer", name: "Dev C" });
    const done = await contract(false, owner, d);
    await call(user(owner), "select public.confirm_completion($1)", [done.contract]);
    expect(await kinds(d)).toContain("contract_confirmation");
    await call(user(d), "select public.confirm_completion($1)", [done.contract]);
    expect(await kinds(owner)).toEqual(expect.arrayContaining(["contract_confirmation", "contract_completed"]));
    // The person who confirms last is the actor, so they are not notified about it.
    expect(await kinds(d)).not.toContain("contract_completed");
    const other = await contract(false, owner, d);
    await call(user(d), "select public.cancel_contract($1, $2::text)", [other.contract, "Não consigo mais atender."]);
    expect(await kinds(owner)).toContain("contract_cancelled");
    expect((await notifications(owner)).at(-1)?.link).toBe(`/contratacoes/${other.contract}`);
  });

  it("messages notify the other party once until they are read", async () => {
    const owner = await addUser(db, { email: "n8@example.com", role: "client", name: "Dona Quatro" });
    const d = await addUser(db, { email: "n9@example.com", role: "developer", name: "Dev D" });
    const project = await publishedProject(owner);
    const proposal = await propose(d, project);
    const conv = (await val<{ id: string }>(user(owner), "select public.start_conversation($1) as id", [proposal])).id;
    await call(user(owner), "select public.send_message($1, $2::text)", [conv, "Olá, tudo bem?"]);
    await call(user(owner), "select public.send_message($1, $2::text)", [conv, "Pode me responder?"]);
    expect((await notifications(d)).filter((n) => n.kind === "message")).toHaveLength(1);
    await call(user(d), "select public.mark_all_notifications_read()");
    await call(user(owner), "select public.send_message($1, $2::text)", [conv, "Mais uma pergunta."]);
    expect((await notifications(d)).filter((n) => n.kind === "message")).toHaveLength(2);
    expect(await kinds(owner)).not.toContain("message");
  });

  it("an invitation notifies the invitee and a decided report notifies the reporter", async () => {
    const lead = await addUser(db, { email: "n10@example.com", role: "developer", name: "Líder" });
    const mate = await addUser(db, { email: "n11@example.com", role: "developer", name: "Colega" });
    const team = (await val<{ id: string }>(user(lead), "select public.create_team('Equipe Notificada') as id")).id;
    await call(user(lead), "select public.invite_to_team($1, $2::text)", [team, "n11@example.com"]);
    const mine = await notifications(mate);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ kind: "team_invitation", body: "Equipe Notificada", link: "/equipes" });

    const project = await publishedProject();
    const rep = await val<{ id: string }>(user(mate), "select public.create_report('project', $1, 'spam', null::text) as id", [project]);
    await call(user(mod, "aal2"), "select public.resolve_report($1, 'dismiss', $2::text)", [rep.id, "Nada de errado encontrado."]);
    expect(await kinds(mate)).toContain("report_decided");
  });
});

describe("notifications: access and state", () => {
  it("each person reads only their own, nobody writes, and marking read works", async () => {
    const owner = await addUser(db, { email: "n12@example.com", role: "client", name: "Dona Cinco" });
    const d = await addUser(db, { email: "n13@example.com", role: "developer", name: "Dev E" });
    const project = await publishedProject(owner);
    await propose(d, project);
    const first = (await call(user(owner), "select id from public.notifications")).rows[0] as { id: string };

    expect((await call(user(d), "select id from public.notifications where id = $1", [first.id])).rows).toHaveLength(0);
    expect((await call(ANON, "select 1 from public.notifications").catch((e: { code?: string }) => e)) as unknown).toMatchObject({ code: "42501" });
    expect((await failureOf(call(user(owner), "insert into public.notifications (user_id, kind, title, link) values ($1,'x','x','/')", [owner])))?.code).toBe("42501");
    expect((await failureOf(call(user(owner), "select public.notify($1,'x','x','x','/')", [owner])))?.code).toBe("42501");

    // Another person cannot mark it read.
    await call(user(d), "select public.mark_notification_read($1)", [first.id]);
    expect(((await call(user(owner), "select read_at from public.notifications where id = $1", [first.id])).rows[0] as { read_at: string | null }).read_at).toBeNull();
    await call(user(owner), "select public.mark_notification_read($1)", [first.id]);
    expect(((await call(user(owner), "select read_at from public.notifications where id = $1", [first.id])).rows[0] as { read_at: string | null }).read_at).not.toBeNull();
  });

  it("links must be internal paths", async () => {
    const owner = await addUser(db, { email: "n14@example.com", role: "client", name: "Dona Seis" });
    for (const link of ["https://evil.example/", "//evil.example", "evil"]) {
      await expect(db.query("insert into public.notifications (user_id, kind, title, link) values ($1,'x','x',$2)", [owner, link])).rejects.toThrow();
    }
  });
});
