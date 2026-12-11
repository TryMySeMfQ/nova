// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { as, type Db, failureOf, newDb, user } from "./harness";

let db: Db;
beforeAll(async () => {
  db = await newDb();
}, 60_000);

type Who = Parameters<typeof as>[1];
const SERVER: Who = { role: "service_role" };
const consume = async (key: string, max = 3, seconds = 600, who: Who = SERVER) =>
  ((await as(db, who, (d) => d.query("select public.consume_rate_limit($1, $2, $3) as wait", [key, max, seconds]))).rows[0] as { wait: number }).wait;

describe("consume_rate_limit", () => {
  it("allows up to the maximum, then returns the seconds to wait", async () => {
    expect(await consume("a", 3)).toBe(0);
    expect(await consume("a", 3)).toBe(0);
    expect(await consume("a", 3)).toBe(0);
    const wait = await consume("a", 3);
    expect(wait).toBeGreaterThan(0);
    expect(wait).toBeLessThanOrEqual(600);
  });

  it("counts each key on its own", async () => {
    for (let i = 0; i < 4; i++) await consume("b", 3);
    expect(await consume("c", 3)).toBe(0);
  });

  it("starts a new window once the old one has expired", async () => {
    for (let i = 0; i < 4; i++) await consume("d", 3);
    await db.query("update public.rate_limits set window_start = now() - interval '11 minutes' where key = 'd'");
    expect(await consume("d", 3)).toBe(0);
  });

  it("rejects invalid arguments", async () => {
    expect(await failureOf(consume("", 3))).not.toBeNull();
    expect(await failureOf(consume("e", 0))).not.toBeNull();
    expect(await failureOf(consume("e", 3, 0))).not.toBeNull();
  });

  it("is not callable by browsers, and the counters are unreadable to them", async () => {
    expect(await failureOf(consume("f", 3, 600, { role: "anon" }))).not.toBeNull();
    expect(await failureOf(consume("f", 3, 600, user("00000000-0000-0000-0000-000000000001")))).not.toBeNull();
    expect(await failureOf(as(db, { role: "anon" }, (d) => d.query("select * from public.rate_limits")))).not.toBeNull();
    expect(await failureOf(as(db, user("00000000-0000-0000-0000-000000000001"), (d) => d.query("select * from public.rate_limits")))).not.toBeNull();
  });
});
