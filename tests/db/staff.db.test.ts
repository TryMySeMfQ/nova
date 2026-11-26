// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, makeStaff, newDb, user } from "./harness";

let db: Db;
let admin: string;
let mod: string;
let plain: string;
let other: string;

beforeAll(async () => {
  db = await newDb();
  admin = await addUser(db, { email: "admin@example.com", role: "client" });
  mod = await addUser(db, { email: "mod@example.com", role: "client" });
  plain = await addUser(db, { email: "plain@example.com", role: "developer" });
  other = await addUser(db, { email: "other@example.com", role: "developer" });
  await makeStaff(db, admin, "administrator");
  await makeStaff(db, mod, "moderator");
}, 60_000);

const hasAccess = (who: Parameters<typeof as>[1]) =>
  as(db, who, async (d) => (await d.query<{ ok: boolean }>("select public.has_staff_access() as ok")).rows[0].ok);

describe("has_staff_access requires staff membership AND a 2FA session", () => {
  it("is false for a regular user, even with 2FA", async () => {
    expect(await hasAccess(user(plain, "aal2"))).toBe(false);
  });
  it("is false for staff without the second factor", async () => {
    expect(await hasAccess(user(mod, "aal1"))).toBe(false);
    expect(await hasAccess(user(admin, "aal1"))).toBe(false);
  });
  it("is true for staff with a 2FA session", async () => {
    expect(await hasAccess(user(mod, "aal2"))).toBe(true);
    expect(await hasAccess(user(admin, "aal2"))).toBe(true);
  });
});

describe("staff_members", () => {
  const count = (who: Parameters<typeof as>[1]) =>
    as(db, who, async (d) => (await d.query("select user_id from public.staff_members")).rows.length);

  it("a regular user sees nobody", async () => {
    expect(await count(user(plain))).toBe(0);
  });
  it("staff see only their own row without 2FA, so the app can ask for it", async () => {
    expect(await count(user(mod, "aal1"))).toBe(1);
    expect(await count(user(admin, "aal1"))).toBe(1);
  });
  it("a moderator with 2FA still sees only their own row", async () => {
    expect(await count(user(mod, "aal2"))).toBe(1);
  });
  it("an administrator with 2FA sees everyone", async () => {
    expect(await count(user(admin, "aal2"))).toBe(2);
  });
  it("visitors have no access", async () => {
    const f = await failureOf(as(db, { role: "anon" }, (d) => d.query("select * from public.staff_members")));
    expect(f?.code).toBe("42501");
  });
  it.each([
    ["insert", "insert into public.staff_members (user_id, role) values (gen_random_uuid(), 'administrator')"],
    ["update", "update public.staff_members set role = 'administrator'"],
    ["delete", "delete from public.staff_members"],
  ])("nobody can %s directly through the API, not even an administrator with 2FA", async (_n, sql) => {
    const f = await failureOf(as(db, user(admin, "aal2"), (d) => d.query(sql)));
    expect(f?.code).toBe("42501");
  });
});

describe("grant_staff_role and revoke_staff_role", () => {
  const grant = (who: Parameters<typeof as>[1], email: string, role: string) =>
    as(db, who, (d) => d.query("select public.grant_staff_role($1::text, $2::public.staff_role)", [email, role]));

  it("is forbidden for regular users, moderators and administrators without 2FA", async () => {
    for (const who of [user(plain, "aal2"), user(mod, "aal2"), user(admin, "aal1")]) {
      expect((await failureOf(grant(who, "other@example.com", "moderator")))?.code).toBe("42501");
    }
  });
  it("is not callable by visitors", async () => {
    const f = await failureOf(as(db, { role: "anon" }, (d) => d.query("select public.grant_staff_role('a@b.co','moderator')")));
    expect(f?.code).toBe("42501");
  });
  it("reports an unknown e-mail", async () => {
    expect((await failureOf(grant(user(admin, "aal2"), "ninguem@example.com", "moderator")))?.code).toBe("P0002");
  });
  it("lets an administrator with 2FA grant a role, and audits it", async () => {
    expect(await failureOf(grant(user(admin, "aal2"), "OTHER@example.com", "moderator"))).toBeNull();
    expect(await hasAccess(user(other, "aal2"))).toBe(true);

    const rows = await as(db, user(admin, "aal2"), async (d) =>
      (await d.query<{ action: string; actor_id: string }>("select action, actor_id from public.audit_log order by id")).rows,
    );
    expect(rows.at(-1)).toMatchObject({ action: "staff.grant", actor_id: admin });
  });
  it("administrators cannot revoke themselves", async () => {
    const f = await failureOf(as(db, user(admin, "aal2"), (d) => d.query("select public.revoke_staff_role($1)", [admin])));
    expect(f?.message).toMatch(/cannot_revoke_self/);
  });
  it("revokes access and audits it", async () => {
    await as(db, user(admin, "aal2"), (d) => d.query("select public.revoke_staff_role($1)", [other]));
    expect(await hasAccess(user(other, "aal2"))).toBe(false);
    const actions = await as(db, user(admin, "aal2"), async (d) =>
      (await d.query<{ action: string }>("select action from public.audit_log order by id")).rows.map((r) => r.action),
    );
    expect(actions).toEqual(["staff.grant", "staff.revoke"]);
  });
});

describe("audit_log", () => {
  it("is readable only by an administrator with 2FA", async () => {
    const read = (who: Parameters<typeof as>[1]) =>
      as(db, who, async (d) => (await d.query("select id from public.audit_log")).rows.length);
    expect(await read(user(plain, "aal2"))).toBe(0);
    expect(await read(user(mod, "aal2"))).toBe(0);
    expect(await read(user(admin, "aal1"))).toBe(0);
    expect(await read(user(admin, "aal2"))).toBeGreaterThan(0);
  });
  it("cannot be written or altered through the API", async () => {
    for (const sql of [
      "insert into public.audit_log (action, target_type, target_id) values ('x','y','z')",
      "update public.audit_log set action = 'x'",
      "delete from public.audit_log",
    ]) {
      expect((await failureOf(as(db, user(admin, "aal2"), (d) => d.query(sql))))?.code).toBe("42501");
    }
  });
  it("write_audit is an internal helper, not callable by API roles", async () => {
    const f = await failureOf(as(db, user(admin, "aal2"), (d) => d.query("select public.write_audit('a','b','c')")));
    expect(f?.code).toBe("42501");
  });
});

describe("list_staff", () => {
  const list = (who: Parameters<typeof as>[1]) =>
    as(db, who, async (d) =>
      (await d.query<{ email: string; role: string; display_name: string }>("select email, role, display_name from public.list_staff() order by email")).rows,
    );

  it("returns names and e-mails to an administrator with 2FA", async () => {
    const rows = await list(user(admin, "aal2"));
    expect(rows.map((r) => r.email)).toEqual(["admin@example.com", "mod@example.com"]);
    expect(rows[0]).toMatchObject({ role: "administrator", display_name: "admin" });
  });
  it("is forbidden for everyone else", async () => {
    for (const who of [user(admin, "aal1"), user(mod, "aal2"), user(plain, "aal2")]) {
      expect((await failureOf(list(who)))?.code).toBe("42501");
    }
    expect((await failureOf(list({ role: "anon" })))?.code).toBe("42501");
  });
});
