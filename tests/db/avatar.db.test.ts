// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, newDb, user } from "./harness";

let db: Db;
let dev: string;
let client: string;

type Who = Parameters<typeof as>[1];

beforeAll(async () => {
  db = await newDb();
  dev = await addUser(db, { email: "d@example.com", role: "developer", name: "Dev" });
  client = await addUser(db, { email: "c@example.com", role: "client", name: "Contratante" });
}, 60_000);

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));
const unlocks = async (who: Who) =>
  (await call(who, "select public.my_avatar_unlocks() as u")).rows[0] as { u: { colors: string[]; frames: string[] } };
const addXp = (id: string, points: number, key: string) =>
  db.query("insert into public.xp_events (user_id, kind, ref, points) values ($1, 'challenge', $3, $2)", [id, points, key]);

describe("developer avatar", () => {
  it("a new developer has two free colors and no frames", async () => {
    const { u } = await unlocks(user(dev));
    expect(u.colors).toEqual(["aurora", "mar"]);
    expect(u.frames).toEqual([]);
  });

  it("refuses a frame the developer has not unlocked, and changes nothing", async () => {
    const error = (await failureOf(call(user(dev), "select public.set_my_avatar('aurora', 'coroa')")))?.message;
    expect(error).toMatch(/avatar_locked/);
    const row = (await db.query("select avatar_color, avatar_frame from public.profiles where id = $1", [dev])).rows[0];
    expect(row).toEqual({ avatar_color: null, avatar_frame: null });
  });

  it("refuses a color that needs a badge the developer does not have", async () => {
    expect((await failureOf(call(user(dev), "select public.set_my_avatar('ouro', null)")))?.message).toMatch(/avatar_locked/);
  });

  it("unlocks frames with the level and colors with badges", async () => {
    // A frozen account is not recalculated, so the seeded XP and badge are kept as they are.
    await db.query("insert into public.gamification_freezes (user_id, reason) values ($1, 'frozen for the avatar test')", [dev]);
    await addXp(dev, 250, "avatar-test-250");
    await db.query("insert into public.user_badges (user_id, badge_code) values ($1, 'first_delivery')", [dev]);
    const { u } = await unlocks(user(dev));
    expect(u.frames).toEqual(["anel", "duplo"]);
    expect(u.colors).toContain("mata");
    await call(user(dev), "select public.set_my_avatar('mata', 'duplo')");
    const row = (await db.query("select avatar_color, avatar_frame from public.profiles where id = $1", [dev])).rows[0];
    expect(row).toEqual({ avatar_color: "mata", avatar_frame: "duplo" });
  });

  it("null clears the choice", async () => {
    await call(user(dev), "select public.set_my_avatar(null, null)");
    const row = (await db.query("select avatar_color, avatar_frame from public.profiles where id = $1", [dev])).rows[0];
    expect(row).toEqual({ avatar_color: null, avatar_frame: null });
  });

  it("cannot be written directly, only through the function", async () => {
    expect((await failureOf(call(user(dev), "update public.profiles set avatar_frame = 'coroa' where id = $1", [dev])))?.message).toMatch(/permission denied/i);
  });

  it("is for developers only, and needs a session", async () => {
    expect((await failureOf(call(user(client), "select public.set_my_avatar('aurora', null)")))?.message).toMatch(/forbidden/);
    expect((await failureOf(call({ role: "anon" }, "select public.set_my_avatar('aurora', null)")))?.message).toMatch(/permission denied/i);
  });

  it("is visible on a public developer profile", async () => {
    await call(user(dev), "select public.set_my_avatar('aurora', null)");
    const seen = await call({ role: "anon" }, "select avatar_color from public.profiles where id = $1", [dev]);
    expect(seen.rows[0]).toEqual({ avatar_color: "aurora" });
  });
});
