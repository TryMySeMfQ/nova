// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, makeStaff, newDb, user } from "./harness";

let db: Db;
let c1: string; // client, owner
let c2: string; // another client
let d1: string; // developer
let d2: string; // another developer
let mod: string; // moderator (also a client account)

const GOOD = {
  title: "Aplicativo de gestão de estoque",
  description: "Preciso de um aplicativo web simples para controlar o estoque da minha loja.",
  min: 150000,
  max: 300000,
  note: "Pagamento em duas parcelas, combinado entre as partes.",
  slots: 1,
};

beforeAll(async () => {
  db = await newDb();
  c1 = await addUser(db, { email: "c1@example.com", role: "client", name: "Contratante Um" });
  c2 = await addUser(db, { email: "c2@example.com", role: "client", name: "Contratante Dois" });
  d1 = await addUser(db, { email: "d1@example.com", role: "developer", name: "Dev Um" });
  d2 = await addUser(db, { email: "d2@example.com", role: "developer", name: "Dev Dois" });
  mod = await addUser(db, { email: "mod@example.com", role: "client", name: "Moderadora" });
  await makeStaff(db, mod, "moderator");
}, 60_000);

type Who = Parameters<typeof as>[1];
const ANON: Who = { role: "anon" };

const createProject = (who: Who, o: Partial<typeof GOOD> = {}) =>
  as(db, who, async (d) => {
    const p = { ...GOOD, ...o };
    const { rows } = await d.query<{ id: string }>(
      "select public.create_project($1::text,$2::text,$3::int,$4::int,$5::text,$6::int) as id",
      [p.title, p.description, p.min, p.max, p.note, p.slots],
    );
    return rows[0].id;
  });

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));
const submit = (who: Who, id: string) => call(who, "select public.submit_project($1)", [id]);
const review = (who: Who, id: string, approve: boolean, note: string | null = null) =>
  call(who, "select public.review_project($1, $2, $3::text)", [id, approve, note]);
const statusOf = async (id: string) =>
  (await db.query<{ status: string }>("select status from public.projects where id = $1", [id])).rows[0].status;
const visibleIds = (who: Who, table = "projects") =>
  as(db, who, async (d) => (await d.query<{ id: string }>(`select id from public.${table}`)).rows.map((r) => r.id));

/** A project that is already published. */
async function publishedProject(owner = c1) {
  const id = await createProject(user(owner));
  await submit(user(owner), id);
  await review(user(mod, "aal2"), id, true);
  return id;
}

describe("creating projects", () => {
  it("a client creates a draft owned by themselves", async () => {
    const id = await createProject(user(c1));
    const { rows } = await db.query<{ owner_id: string; status: string; slots: number }>(
      "select owner_id, status, slots from public.projects where id = $1", [id]);
    expect(rows[0]).toMatchObject({ owner_id: c1, status: "draft", slots: 1 });
  });
  it("developers cannot create projects", async () => {
    expect((await failureOf(createProject(user(d1))))?.code).toBe("42501");
  });
  it("visitors cannot call the function", async () => {
    expect((await failureOf(createProject(ANON)))?.code).toBe("42501");
  });
  it.each([0, 11, -1])("rejects %i slots", async (slots) => {
    expect((await failureOf(createProject(user(c1), { slots })))?.code).toBe("23514");
  });
  it("accepts 1 to 10 slots", async () => {
    for (const slots of [1, 10]) expect(await failureOf(createProject(user(c1), { slots }))).toBeNull();
  });
  it("every project must be paid: zero or inverted ranges are rejected (D-23)", async () => {
    expect((await failureOf(createProject(user(c1), { min: 0, max: 0 })))?.code).toBe("23514");
    expect((await failureOf(createProject(user(c1), { min: 500, max: 100 })))?.code).toBe("23514");
  });
  it("enforces title and description sizes", async () => {
    expect((await failureOf(createProject(user(c1), { title: "abc" })))?.code).toBe("23514");
    expect((await failureOf(createProject(user(c1), { description: "curta" })))?.code).toBe("23514");
  });
  it("clients cannot write the tables directly", async () => {
    for (const sql of [
      "insert into public.projects (owner_id,title,description,remuneration_min_cents,remuneration_max_cents) values (gen_random_uuid(),'Titulo valido','x'||repeat('a',30),1,1)",
      "update public.projects set status = 'published'",
      "delete from public.projects",
    ]) {
      expect((await failureOf(call(user(c1), sql)))?.code).toBe("42501");
    }
  });
});

describe("who can see a project", () => {
  it("drafts are visible only to the owner", async () => {
    const id = await createProject(user(c1));
    expect(await visibleIds(user(c1))).toContain(id);
    for (const who of [ANON, user(c2), user(d1), user(mod, "aal2")]) {
      expect(await visibleIds(who)).not.toContain(id);
    }
  });
  it("a project in review is visible to the owner and to a moderator with 2FA only", async () => {
    const id = await createProject(user(c1));
    await submit(user(c1), id);
    expect(await visibleIds(user(c1))).toContain(id);
    expect(await visibleIds(user(mod, "aal2"))).toContain(id);
    for (const who of [ANON, user(c2), user(d1), user(mod, "aal1")]) {
      expect(await visibleIds(who)).not.toContain(id);
    }
  });
  it("a published project is visible to everyone, including visitors", async () => {
    const id = await publishedProject();
    for (const who of [ANON, user(c2), user(d1)]) expect(await visibleIds(who)).toContain(id);
  });
  it("closed and cancelled projects leave the public listing", async () => {
    const a = await publishedProject();
    const b = await publishedProject();
    await call(user(c1), "select public.close_project($1)", [a]);
    await call(user(c1), "select public.cancel_project($1)", [b]);
    for (const id of [a, b]) {
      expect(await visibleIds(ANON)).not.toContain(id);
      expect(await visibleIds(user(c1))).toContain(id);
    }
  });
  it("supports Portuguese full-text search", async () => {
    const id = await publishedProject();
    const hit = await as(db, ANON, async (d) =>
      (await d.query<{ id: string }>("select id from public.projects where search @@ websearch_to_tsquery('portuguese', 'aplicativos estoques')")).rows.map((r) => r.id));
    expect(hit).toContain(id);
  });
});

describe("submitting and reviewing", () => {
  it("only the owner can submit", async () => {
    const id = await createProject(user(c1));
    expect((await failureOf(submit(user(c2), id)))?.code).toBe("P0002");
    expect((await failureOf(submit(user(d1), id)))?.code).toBe("42501");
    expect(await failureOf(submit(user(c1), id))).toBeNull();
    expect(await statusOf(id)).toBe("in_review");
  });
  it("a project in review cannot be edited or resubmitted by the owner", async () => {
    const id = await createProject(user(c1));
    await submit(user(c1), id);
    const upd = call(user(c1), "select public.update_project($1,$2::text,$3::text,$4::int,$5::int,$6::text,$7::int)",
      [id, GOOD.title, GOOD.description, 1, 2, null, 1]);
    expect((await failureOf(upd))?.code).toBe("55000");
    expect((await failureOf(submit(user(c1), id)))?.code).toBe("55000");
  });
  it("review is forbidden without staff access or without 2FA", async () => {
    const id = await createProject(user(c1));
    await submit(user(c1), id);
    for (const who of [user(c1), user(d1), user(mod, "aal1"), ANON]) {
      expect((await failureOf(review(who, id, true)))?.code).toBe("42501");
    }
    expect(await statusOf(id)).toBe("in_review");
  });
  it("approving publishes it and records the decision and an audit entry", async () => {
    const id = await createProject(user(c1));
    await submit(user(c1), id);
    await review(user(mod, "aal2"), id, true);
    expect(await statusOf(id)).toBe("published");
    const r = await db.query<{ decision: string; reviewer_id: string }>(
      "select decision, reviewer_id from public.project_reviews where project_id = $1", [id]);
    expect(r.rows).toEqual([{ decision: "approved", reviewer_id: mod }]);
    const a = await db.query<{ action: string }>("select action from public.audit_log where target_id = $1", [id]);
    expect(a.rows.map((x) => x.action)).toEqual(["project.approve"]);
  });
  it("rejecting requires a reason of at least 10 characters", async () => {
    const id = await createProject(user(c1));
    await submit(user(c1), id);
    expect((await failureOf(review(user(mod, "aal2"), id, false, "curto")))?.code).toBe("23514");
    expect((await failureOf(review(user(mod, "aal2"), id, false, null)))?.code).toBe("23514");
    expect(await statusOf(id)).toBe("in_review");
  });
  it("a rejected project returns to the owner with the reason; it can be fixed and resubmitted", async () => {
    const id = await createProject(user(c1));
    await submit(user(c1), id);
    await review(user(mod, "aal2"), id, false, "Descreva melhor o escopo do projeto.");
    expect(await statusOf(id)).toBe("rejected");
    expect(await visibleIds(ANON)).not.toContain(id);

    const reasons = await as(db, user(c1), async (d) =>
      (await d.query<{ note: string }>("select note from public.project_reviews where project_id = $1", [id])).rows);
    expect(reasons[0].note).toBe("Descreva melhor o escopo do projeto.");

    const status = await as(db, user(c1), async (d) =>
      (await d.query<{ s: string }>("select public.update_project($1,$2::text,$3::text,$4::int,$5::int,$6::text,$7::int) as s",
        [id, "Aplicativo de estoque", GOOD.description + " Detalhes adicionais do escopo.", 1000, 2000, null, 2])).rows[0].s);
    expect(status).toBe("rejected");
    await submit(user(c1), id);
    expect(await statusOf(id)).toBe("in_review");
  });
  it("the rejection reason is private to the owner and staff", async () => {
    const id = await createProject(user(c1));
    await submit(user(c1), id);
    await review(user(mod, "aal2"), id, false, "Motivo privado da rejeição.");
    for (const who of [user(c2), user(d1), user(mod, "aal1")]) {
      expect(await visibleIds(who, "project_reviews")).toEqual([]);
    }
    expect((await failureOf(as(db, ANON, (d) => d.query("select * from public.project_reviews"))))?.code).toBe("42501");
    expect((await visibleIds(user(mod, "aal2"), "project_reviews")).length).toBeGreaterThan(0);
  });
  it("cannot review a project that is not in review, or review twice", async () => {
    const draft = await createProject(user(c1));
    expect((await failureOf(review(user(mod, "aal2"), draft, true)))?.code).toBe("55000");
    const published = await publishedProject();
    expect((await failureOf(review(user(mod, "aal2"), published, false, "Segunda decisão indevida.")))?.code).toBe("55000");
  });
  it("a moderator cannot review their own project", async () => {
    const id = await createProject(user(mod));
    await submit(user(mod), id);
    const f = await failureOf(review(user(mod, "aal2"), id, true));
    expect(f?.message).toMatch(/cannot_review_own_project/);
  });
  it("editing a published project sends it back to review and hides it from the public", async () => {
    const id = await publishedProject();
    const status = await as(db, user(c1), async (d) =>
      (await d.query<{ s: string }>("select public.update_project($1,$2::text,$3::text,$4::int,$5::int,$6::text,$7::int) as s",
        [id, "Novo título do projeto", GOOD.description, GOOD.min, GOOD.max, null, 3])).rows[0].s);
    expect(status).toBe("in_review");
    expect(await visibleIds(ANON)).not.toContain(id);
  });
  it("only the owner can edit, close or cancel", async () => {
    const id = await publishedProject();
    for (const fn of ["close_project", "cancel_project"]) {
      expect((await failureOf(call(user(c2), `select public.${fn}($1)`, [id])))?.code).toBe("P0002");
      expect((await failureOf(call(user(d1), `select public.${fn}($1)`, [id])))?.code).toBe("42501");
    }
  });
});

describe("proposals", () => {
  const propose = (who: Who, project: string, message = "Tenho experiência com sistemas de estoque e posso entregar em quatro semanas.") =>
    as(db, who, async (d) => (await d.query<{ id: string }>("select public.send_proposal($1, $2::text) as id", [project, message])).rows[0].id);

  it("a developer can propose to a published project", async () => {
    const project = await publishedProject();
    const id = await propose(user(d1), project);
    const { rows } = await db.query<{ developer_id: string; status: string }>("select developer_id, status from public.proposals where id = $1", [id]);
    expect(rows[0]).toEqual({ developer_id: d1, status: "pending" });
  });
  it("clients and visitors cannot propose (one role per account, D-02)", async () => {
    const project = await publishedProject();
    expect((await failureOf(propose(user(c2), project)))?.code).toBe("42501");
    expect((await failureOf(propose(ANON, project)))?.code).toBe("42501");
  });
  it("cannot propose to a project that is not published", async () => {
    const draft = await createProject(user(c1));
    expect((await failureOf(propose(user(d1), draft)))?.message).toMatch(/project_not_open/);
    const closed = await publishedProject();
    await call(user(c1), "select public.close_project($1)", [closed]);
    expect((await failureOf(propose(user(d1), closed)))?.message).toMatch(/project_not_open/);
  });
  it("one active proposal per developer and project, and projects accept many proposals (D-05)", async () => {
    const project = await publishedProject();
    await propose(user(d1), project);
    expect((await failureOf(propose(user(d1), project)))?.message).toMatch(/already_proposed/);
    expect(await failureOf(propose(user(d2), project))).toBeNull();
  });
  it("enforces the message size", async () => {
    const project = await publishedProject();
    expect((await failureOf(propose(user(d1), project, "curta")))?.code).toBe("23514");
    expect((await failureOf(propose(user(d1), project, "x".repeat(2001))))?.code).toBe("23514");
  });
  it("only the author and the project owner can read a proposal", async () => {
    const project = await publishedProject();
    const id = await propose(user(d1), project);
    expect(await visibleIds(user(d1), "proposals")).toContain(id);
    expect(await visibleIds(user(c1), "proposals")).toContain(id);
    for (const who of [user(d2), user(c2), user(mod, "aal2"), user(mod, "aal1")]) {
      expect(await visibleIds(who, "proposals")).not.toContain(id);
    }
    expect((await failureOf(as(db, ANON, (d) => d.query("select * from public.proposals"))))?.code).toBe("42501");
  });
  it("proposals cannot be edited: there is no update path, only withdrawal (D-26)", async () => {
    const project = await publishedProject();
    const id = await propose(user(d1), project);
    expect((await failureOf(call(user(d1), "update public.proposals set message = 'alterada alterada alterada' where id = $1", [id])))?.code).toBe("42501");
    expect((await failureOf(call(user(d1), "delete from public.proposals where id = $1", [id])))?.code).toBe("42501");
    expect((await failureOf(call(user(d1), "insert into public.proposals (project_id, developer_id, message) values ($1,$2,'mensagem direta sem função válida')", [project, d1])))?.code).toBe("42501");
  });
  it("the author can withdraw once; others cannot; a new proposal is allowed afterwards (Q24)", async () => {
    const project = await publishedProject();
    const id = await propose(user(d1), project);
    expect((await failureOf(call(user(d2), "select public.withdraw_proposal($1)", [id])))?.code).toBe("P0002");
    expect((await failureOf(call(user(c1), "select public.withdraw_proposal($1)", [id])))?.code).toBe("42501");
    expect(await failureOf(call(user(d1), "select public.withdraw_proposal($1)", [id]))).toBeNull();
    expect((await failureOf(call(user(d1), "select public.withdraw_proposal($1)", [id])))?.code).toBe("55000");
    expect(await failureOf(propose(user(d1), project))).toBeNull();
  });
  it("cancelling a project withdraws its pending proposals", async () => {
    const project = await publishedProject();
    const id = await propose(user(d1), project);
    await call(user(c1), "select public.cancel_project($1)", [project]);
    const { rows } = await db.query<{ status: string }>("select status from public.proposals where id = $1", [id]);
    expect(rows[0].status).toBe("withdrawn");
  });
});

describe("profile visibility needed by the workflow", () => {
  const canSeeProfile = (who: Who, id: string) =>
    as(db, who, async (d) => (await d.query("select id from public.profiles where id = $1", [id])).rows.length === 1);

  it("signed-in users see the owner of a published project; visitors do not (Q27)", async () => {
    await publishedProject(c1);
    expect(await canSeeProfile(user(d1), c1)).toBe(true);
    expect(await canSeeProfile(ANON, c1)).toBe(false);
  });
  it("an owner sees who proposed even when that developer's profile is private; unrelated clients do not", async () => {
    const shy = await addUser(db, { email: "shy@example.com", role: "developer", name: "Dev Reservada" });
    await db.query("update public.profiles set is_public = false where id = $1", [shy]);
    expect(await canSeeProfile(user(c1), shy)).toBe(false); // not related yet

    const project = await publishedProject(c1);
    await as(db, user(shy), (d) => d.query("select public.send_proposal($1, $2::text)", [project, "Posso ajudar com este projeto de estoque."]));
    expect(await canSeeProfile(user(c1), shy)).toBe(true);
    expect(await canSeeProfile(user(c2), shy)).toBe(false);
    expect(await canSeeProfile(ANON, shy)).toBe(false);
  });
  it("a private developer is not exposed just because someone else proposed", async () => {
    const lonely = await addUser(db, { email: "lonely@example.com", role: "developer" });
    await db.query("update public.profiles set is_public = false where id = $1", [lonely]);
    await publishedProject(c1);
    expect(await canSeeProfile(user(c1), lonely)).toBe(false);
    expect(await canSeeProfile(ANON, lonely)).toBe(false);
  });
  it("a moderator with 2FA sees the owner of a project in review, without 2FA does not", async () => {
    const owner = await addUser(db, { email: "novo-dono@example.com", role: "client" });
    const id = await createProject(user(owner));
    await submit(user(owner), id);
    expect(await canSeeProfile(user(mod, "aal2"), owner)).toBe(true);
    expect(await canSeeProfile(user(mod, "aal1"), owner)).toBe(false);
  });
});
