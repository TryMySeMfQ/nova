// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, makeStaff, newDb, user } from "./harness";

let db: Db;
let client: string;
let mod: string;
let admin: string;

type Who = Parameters<typeof as>[1];
const ANON: Who = { role: "anon" };
const MESSAGE = "Tenho experiência com o assunto e posso entregar em duas semanas.";
const BIO = "Desenvolvedora full stack em início de carreira.";
let counter = 0;

beforeAll(async () => {
  db = await newDb();
  client = await addUser(db, { email: "c@example.com", role: "client", name: "Contratante" });
  mod = await addUser(db, { email: "m@example.com", role: "client", name: "Moderadora" });
  admin = await addUser(db, { email: "a@example.com", role: "client", name: "Administradora" });
  await makeStaff(db, mod, "moderator");
  await makeStaff(db, admin, "administrator");
}, 60_000);

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));
const val = async <T>(who: Who, sql: string, params: unknown[] = []) => (await call(who, sql, params)).rows[0] as T;
const newDev = () => addUser(db, { email: `dev${++counter}@example.com`, role: "developer", name: `Dev ${counter}` });

type Progress = { xp: number; level: number; level_floor: number; next_level_at: number | null; frozen: boolean };
const progress = async (who: string) => (await val<{ p: Progress }>(user(who), "select public.my_progress() as p")).p;
const badgesOf = async (who: string) =>
  (await db.query<{ badge_code: string }>("select badge_code from public.user_badges where user_id = $1 order by badge_code", [who])).rows.map(
    (r) => r.badge_code,
  );

async function publishedProject(owner = client) {
  const id = (await val<{ id: string }>(user(owner),
    "select public.create_project('Projeto para testes','Descrição longa o bastante para o projeto de testes.',100000,200000,null::text,1) as id")).id;
  await call(user(owner), "select public.submit_project($1)", [id]);
  await call(user(mod, "aal2"), "select public.review_project($1, true, null::text)", [id]);
  return id;
}
const propose = async (d: string, project: string) =>
  (await val<{ id: string }>(user(d), "select public.send_proposal($1, $2::text) as id", [project, MESSAGE])).id;

async function hire(d: string) {
  const proposal = await propose(d, await publishedProject());
  const id = (await val<{ id: string }>(user(client), "select public.accept_proposal($1) as id", [proposal])).id;
  return id;
}
async function complete(contract: string, d: string) {
  await call(user(client), "select public.confirm_completion($1)", [contract]);
  await call(user(d), "select public.confirm_completion($1)", [contract]);
}
const review = (who: string, contract: string, reviewee: string, rating: number) =>
  call(user(who), "select public.submit_review($1, $2, $3::int, null::text) as id", [contract, reviewee, rating]);
/** The contractor rates the developer, who rates back, so the review is published. */
async function rate(contract: string, d: string, rating: number) {
  const r = (await review(client, contract, d, rating)).rows[0] as { id: string };
  await review(d, contract, client, 5);
  return r.id;
}

describe("privileges", () => {
  it("nobody writes the gamification tables through the API", async () => {
    const d = await newDev();
    for (const table of ["xp_events", "user_badges", "challenges", "gamification_freezes", "badges"]) {
      const insert = await failureOf(call(user(d), `insert into public.${table} select * from public.${table} limit 0`));
      expect(insert?.code, table).toBe("42501");
    }
    expect((await failureOf(call(user(d), "update public.user_badges set is_public = true")))?.code).toBe("42501");
    expect((await failureOf(call(user(d), "delete from public.xp_events")))?.code).toBe("42501");
  });
  it("internal functions are not callable through the API", async () => {
    const d = await newDev();
    for (const fn of ["gamification_sync($1)", "gamification_facts($1)", "gamification_earned_badges($1)"]) {
      expect((await failureOf(call(user(d), `select public.${fn}`, [d])))?.code, fn).toBe("42501");
    }
  });
  it("visitors cannot read progress, but the badge catalog is public", async () => {
    expect((await failureOf(call(ANON, "select * from public.xp_events")))?.code).toBe("42501");
    expect((await failureOf(call(ANON, "select public.my_progress()")))?.code).toBe("42501");
    expect((await call(ANON, "select code from public.badges")).rows).toHaveLength(10);
  });
});

describe("XP from verified facts", () => {
  it("a new developer starts at level 1 with nothing", async () => {
    const d = await newDev();
    expect(await progress(d)).toMatchObject({ xp: 0, level: 1, level_floor: 0, next_level_at: 100, frozen: false });
    expect(await badgesOf(d)).toEqual([]);
  });

  it("a complete profile needs a bio of 20+ characters and a public profile (D-70)", async () => {
    const d = await newDev();
    await call(user(d), "update public.profiles set bio = 'Curta demais', is_public = true where id = $1", [d]);
    expect((await progress(d)).xp).toBe(0);
    await call(user(d), "update public.profiles set bio = $2, is_public = false where id = $1", [d, BIO]);
    expect((await progress(d)).xp).toBe(0);
    await call(user(d), "update public.profiles set is_public = true where id = $1", [d]);
    expect((await progress(d)).xp).toBe(50);
    expect(await badgesOf(d)).toEqual(["profile_complete"]);
  });

  it("a fact counts once, however many times progress is recalculated or the profile is saved", async () => {
    const d = await newDev();
    await call(user(d), "update public.profiles set bio = $2, is_public = true where id = $1", [d, BIO]);
    await call(user(d), "update public.profiles set bio = $2 where id = $1", [d, `${BIO} Atualizada.`]);
    await progress(d);
    await progress(d);
    expect((await progress(d)).xp).toBe(50);
    const rows = await db.query("select 1 from public.xp_events where user_id = $1", [d]);
    expect(rows.rows).toHaveLength(1);
  });

  it("the first proposal gives 20 XP only once", async () => {
    const d = await newDev();
    await propose(d, await publishedProject());
    expect((await progress(d)).xp).toBe(20);
    await propose(d, await publishedProject());
    expect((await progress(d)).xp).toBe(20);
    expect(await badgesOf(d)).toEqual(["first_proposal"]);
  });

  it("hire, delivery and a published 5-star review earn XP, level and badges", async () => {
    const d = await newDev();
    const contract = await hire(d);
    expect((await progress(d)).xp).toBe(20 + 40);
    expect(await badgesOf(d)).toEqual(["first_hire", "first_proposal"]);

    await complete(contract, d);
    expect(await progress(d)).toMatchObject({ xp: 160, level: 2, level_floor: 100, next_level_at: 250 });
    expect(await badgesOf(d)).toContain("first_delivery");

    // A review stays private until both sides reviewed, so it earns nothing yet.
    await review(client, contract, d, 5);
    expect((await progress(d)).xp).toBe(160);
    await review(d, contract, client, 5);
    expect(await progress(d)).toMatchObject({ xp: 190, level: 2 });
    expect(await badgesOf(d)).toContain("first_five_star");
  });

  it("a 3-star review earns no XP", async () => {
    const d = await newDev();
    const contract = await hire(d);
    await complete(contract, d);
    await rate(contract, d, 3);
    expect((await progress(d)).xp).toBe(20 + 40 + 100);
  });

  it("a contractor never earns XP or badges (only developers, D-67)", async () => {
    expect(await progress(client)).toMatchObject({ xp: 0, level: 1 });
    expect(await badgesOf(client)).toEqual([]);
  });
});

describe("antiabuse: reversals", () => {
  it("a hidden review reverses its XP and badge", async () => {
    const d = await newDev();
    const contract = await hire(d);
    await complete(contract, d);
    const id = await rate(contract, d, 5);
    expect((await progress(d)).xp).toBe(190);

    const rep = await val<{ id: string }>(user(d), "select public.create_report('review', $1, 'abuse', null::text) as id", [id]);
    await call(user(mod, "aal2"), "select public.resolve_report($1, 'hide_review', $2::text)", [rep.id, "Conteúdo removido pela moderação."]);
    expect((await progress(d)).xp).toBe(160);
    expect(await badgesOf(d)).not.toContain("first_five_star");
    const ev = await db.query("select reversed_reason from public.xp_events where user_id = $1 and kind = 'review_received'", [d]);
    expect(ev.rows[0]).toMatchObject({ reversed_reason: "fact_no_longer_valid" });
  });

  it("a cancelled contract no longer counts as a hire", async () => {
    const d = await newDev();
    const contract = await hire(d);
    expect((await progress(d)).xp).toBe(60);
    await call(user(client), "select public.cancel_contract($1, $2::text)", [contract, "Mudança de planos do projeto."]);
    expect((await progress(d)).xp).toBe(20);
    expect(await badgesOf(d)).not.toContain("first_hire");
  });

  it("an administrator reverses an event with a reason, audited, and it stays reversed", async () => {
    const d = await newDev();
    const contract = await hire(d);
    await complete(contract, d);
    const ev = (await db.query<{ id: string }>(
      "select id from public.xp_events where user_id = $1 and kind = 'contract_completed'", [d])).rows[0];

    expect((await failureOf(call(user(mod, "aal2"), "select public.reverse_xp_event($1, $2::text)", [ev.id, "Fraude comprovada na entrega."])))?.code).toBe("42501");
    expect((await failureOf(call(user(admin), "select public.reverse_xp_event($1, $2::text)", [ev.id, "Fraude comprovada na entrega."])))?.code).toBe("42501");
    expect((await failureOf(call(user(admin, "aal2"), "select public.reverse_xp_event($1, $2::text)", [ev.id, "curto"])))?.message).toMatch(/reason_required/);

    await call(user(admin, "aal2"), "select public.reverse_xp_event($1, $2::text)", [ev.id, "Fraude comprovada na entrega."]);
    expect((await progress(d)).xp).toBe(60);
    // The fact is still true, but a manual reversal is never undone by the system.
    await progress(d);
    expect((await progress(d)).xp).toBe(60);
    expect((await failureOf(call(user(admin, "aal2"), "select public.reverse_xp_event($1, $2::text)", [ev.id, "Fraude comprovada na entrega."])))?.message).toMatch(/already_reversed/);
    const audit = await db.query("select details from public.audit_log where action = 'xp.reverse' and target_id = $1", [ev.id]);
    expect(audit.rows).toHaveLength(1);
  });

  it("a frozen account stops changing until it is unfrozen", async () => {
    const d = await newDev();
    await propose(d, await publishedProject());
    expect((await progress(d)).xp).toBe(20);
    await call(user(admin, "aal2"), "select public.freeze_gamification($1, $2::text)", [d, "Suspeita de contas combinadas."]);
    await propose(d, await publishedProject());
    await call(user(d), "update public.profiles set bio = $2, is_public = true where id = $1", [d, BIO]);
    const frozen = await progress(d);
    expect(frozen).toMatchObject({ xp: 20, frozen: true });
    await call(user(admin, "aal2"), "select public.unfreeze_gamification($1)", [d]);
    expect(await progress(d)).toMatchObject({ xp: 70, frozen: false });
  });
});

describe("teams", () => {
  async function teamOf(leader: string, others: string[] = []) {
    const team = (await val<{ id: string }>(user(leader), "select public.create_team($1::text) as id", [`Equipe ${++counter}`])).id;
    for (const m of others) {
      const email = (await db.query<{ email: string }>("select email from auth.users where id = $1", [m])).rows[0].email;
      await call(user(leader), "select public.invite_to_team($1, $2::text)", [team, email]);
      const inv = (await db.query<{ id: string }>("select id from public.team_invitations where invitee_id = $1 order by created_at desc limit 1", [m])).rows[0];
      await call(user(m), "select public.respond_team_invitation($1, true)", [inv.id]);
    }
    return team;
  }

  it("joining a team gives 10 XP, up to 3 teams", async () => {
    const d = await newDev();
    await teamOf(d);
    expect((await progress(d)).xp).toBe(10);
    expect(await badgesOf(d)).toEqual(["team_member"]);
    await teamOf(d);
    await teamOf(d);
    await teamOf(d);
    expect((await progress(d)).xp).toBe(30);
  });

  it("a team contract delivered gives every member the team badge", async () => {
    const lead = await newDev();
    const mate = await newDev();
    const team = await teamOf(lead, [mate]);
    const project = (await val<{ id: string }>(user(client),
      "select public.create_project('Plataforma para equipes','Precisamos de uma equipe para construir uma plataforma completa.',500000,900000,null::text,1) as id")).id;
    await call(user(client), "select public.set_project_modality($1, 'team')", [project]);
    await call(user(client), "select public.submit_project($1)", [project]);
    await call(user(mod, "aal2"), "select public.review_project($1, true, null::text)", [project]);
    const proposal = (await val<{ id: string }>(user(lead), "select public.send_team_proposal($1, $2, $3::text) as id", [project, team, MESSAGE])).id;
    const contract = (await val<{ id: string }>(user(client), "select public.accept_proposal($1) as id", [proposal])).id;
    await call(user(client), "select public.confirm_completion($1)", [contract]);
    await call(user(lead), "select public.confirm_completion($1)", [contract]);

    for (const m of [lead, mate]) {
      expect(await badgesOf(m)).toEqual(expect.arrayContaining(["first_hire", "first_delivery", "team_delivery", "team_member"]));
    }
  });
});

describe("challenges", () => {
  const create = (who: Who, over: Partial<Record<string, unknown>> = {}) => {
    const p = { title: "Conclua uma entrega", description: "Conclua uma contratação durante o desafio.", kind: "contracts_completed", target: 1, start: "now", days: 30, xp: 80, ...over };
    return call(who, "select public.create_challenge($1::text, $2::text, $3::text, $4::int, now() + ($5 || ' minutes')::interval, now() + ($6 || ' days')::interval, $7::int) as id",
      [p.title, p.description, p.kind, p.target, p.start === "now" ? "0" : String(p.start), String(p.days), p.xp]);
  };

  it("only an administrator with 2FA creates challenges, with valid rules", async () => {
    expect((await failureOf(create(user(mod, "aal2"))))?.code).toBe("42501");
    expect((await failureOf(create(user(admin))))?.code).toBe("42501");
    expect((await failureOf(create(user(admin, "aal2"), { xp: 500 })))?.code).toBe("23514");
    expect((await failureOf(create(user(admin, "aal2"), { kind: "free_text" })))?.code).toBe("23514");
    expect((await failureOf(create(user(admin, "aal2"), { days: 400 })))?.code).toBe("23514");
    expect((await failureOf(create(user(admin, "aal2"), { start: "-600" })))?.message).toMatch(/challenge_starts_in_the_past/);
  });

  it("completing a challenge pays its bonus once; later contracts do not pay again", async () => {
    const id = (await create(user(admin, "aal2"), { target: 1, xp: 80 })).rows[0] as { id: string };
    const d = await newDev();
    const c1 = await hire(d);
    const before = (await progress(d)).xp;
    await complete(c1, d);
    expect((await progress(d)).xp).toBe(before + 100 + 80);

    const c2 = await hire(d);
    await complete(c2, d);
    const events = await db.query("select points from public.xp_events where user_id = $1 and kind = 'challenge' and ref = $2", [d, id.id]);
    expect(events.rows).toHaveLength(1);
  });

  it("people see their own progress only for challenges that already started", async () => {
    const future = (await create(user(admin, "aal2"), { start: "1440", days: 10, title: "Desafio futuro" })).rows[0] as { id: string };
    const d = await newDev();
    expect((await call(user(d), "select 1 from public.challenges where id = $1", [future.id])).rows).toHaveLength(0);
    expect((await call(user(admin, "aal2"), "select 1 from public.challenges where id = $1", [future.id])).rows).toHaveLength(1);
    const mine = await call(user(d), "select * from public.my_challenge_progress()");
    expect(mine.rows.every((r) => (r as { progress: number }).progress >= 0)).toBe(true);
    expect(mine.rows.find((r) => (r as { challenge_id: string }).challenge_id === future.id)).toBeUndefined();
  });

  it("ending a running challenge closes it; a future one is deleted", async () => {
    const running = (await create(user(admin, "aal2"), { title: "Desafio em andamento" })).rows[0] as { id: string };
    const future = (await create(user(admin, "aal2"), { start: "1440", title: "Desafio futuro 2" })).rows[0] as { id: string };
    expect((await failureOf(call(user(mod, "aal2"), "select public.end_challenge($1)", [running.id])))?.code).toBe("42501");
    await call(user(admin, "aal2"), "select public.end_challenge($1)", [running.id]);
    await call(user(admin, "aal2"), "select public.end_challenge($1)", [future.id]);
    expect((await db.query("select 1 from public.challenges where id = $1", [future.id])).rows).toHaveLength(0);
    expect((await failureOf(call(user(admin, "aal2"), "select public.end_challenge($1)", [running.id])))?.message).toMatch(/challenge_already_ended/);
  });
});

describe("visibility", () => {
  it("a person sees their own XP events and nobody else's", async () => {
    const a = await newDev();
    const b = await newDev();
    await propose(a, await publishedProject());
    await progress(a);
    expect((await call(user(a), "select 1 from public.xp_events")).rows).toHaveLength(1);
    expect((await call(user(b), "select 1 from public.xp_events")).rows).toHaveLength(0);
    expect((await call(user(client), "select 1 from public.xp_events")).rows).toHaveLength(0);
    expect((await call(user(admin, "aal2"), "select 1 from public.xp_events where user_id = $1", [a])).rows).toHaveLength(1);
  });

  it("only badges the person chose to show are public, and only on a public profile", async () => {
    const d = await newDev();
    await propose(d, await publishedProject());
    await progress(d);
    expect((await call(ANON, "select 1 from public.user_badges where user_id = $1", [d])).rows).toHaveLength(0);

    await call(user(d), "update public.profiles set is_public = false where id = $1", [d]);
    await call(user(d), "select public.set_badge_visibility('first_proposal', true)");
    // Private profile: still hidden.
    expect((await call(ANON, "select 1 from public.user_badges where user_id = $1", [d])).rows).toHaveLength(0);
    await call(user(d), "update public.profiles set is_public = true where id = $1", [d]);
    expect((await call(ANON, "select badge_code from public.user_badges where user_id = $1", [d])).rows).toEqual([{ badge_code: "first_proposal" }]);

    await call(user(d), "select public.set_badge_visibility('first_proposal', false)");
    expect((await call(ANON, "select 1 from public.user_badges where user_id = $1", [d])).rows).toHaveLength(0);
  });

  it("XP and level are never public, and a person cannot show a badge they do not have", async () => {
    const d = await newDev();
    await call(user(d), "update public.profiles set bio = $2, is_public = true where id = $1", [d, BIO]);
    expect((await failureOf(call(ANON, "select * from public.xp_events where user_id = $1", [d])))?.code).toBe("42501");
    expect((await failureOf(call(user(d), "select public.set_badge_visibility('five_deliveries', true)")))?.message).toMatch(/badge_not_found/);
  });
});
