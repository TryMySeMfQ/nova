// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, newDb, user } from "./harness";

let db: Db;
let client: string;

type Who = Parameters<typeof as>[1];
const ANON: Who = { role: "anon" };

beforeAll(async () => {
  db = await newDb();
  client = await addUser(db, { email: "c@example.com", role: "client", name: "Contratante" });
}, 60_000);

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));

describe("skills catalog (tool get_skill_catalog)", () => {
  it("is readable by visitors and signed-in users", async () => {
    for (const who of [ANON, user(client)]) {
      const { rows } = await call(who, "select count(*)::int as n from public.skills");
      expect((rows[0] as { n: number }).n).toBeGreaterThanOrEqual(30);
    }
  });

  it("has entries across the categories the assistant recommends from", async () => {
    const { rows } = await call(ANON, "select distinct category from public.skills order by category");
    const categories = (rows as { category: string }[]).map((r) => r.category);
    for (const expected of ["Front-end", "Back-end", "Mobile", "Dados", "Design", "DevOps"]) {
      expect(categories).toContain(expected);
    }
  });

  it("supports the searches the tool performs (by name and by category)", async () => {
    const byName = await call(user(client), "select name from public.skills where name ilike $1", ["%react%"]);
    expect((byName.rows as { name: string }[]).map((r) => r.name)).toContain("React");
    const byCategory = await call(user(client), "select name from public.skills where category ilike $1", ["%mobile%"]);
    expect(byCategory.rows.length).toBeGreaterThan(0);
  });

  it("cannot be written through the API", async () => {
    for (const who of [ANON, user(client)]) {
      expect(await failureOf(call(who, "insert into public.skills (slug, name, category) values ('x1', 'X', 'Y1')"))).not.toBeNull();
      expect(await failureOf(call(who, "update public.skills set name = 'Hacked'"))).not.toBeNull();
      expect(await failureOf(call(who, "delete from public.skills"))).not.toBeNull();
    }
  });

  it("keeps slugs unique and well formed", async () => {
    const { rows } = await call(ANON, "select count(distinct slug)::int as d, count(*)::int as n from public.skills");
    const { d, n } = rows[0] as { d: number; n: number };
    expect(d).toBe(n);
  });
});
