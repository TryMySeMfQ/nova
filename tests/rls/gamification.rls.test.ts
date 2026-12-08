/**
 * Remote integration tests for gamification (D-65 to D-70): privileges the real project
 * grants and one short end-to-end path through the triggers. Creates throw-away users and
 * deletes them at the end. Run: npm run test:rls
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

const runId = randomUUID().slice(0, 8);
const password = `Rls-${randomUUID()}`;
const ids: string[] = [];

const admin = createClient(url, secretKey, opts);
const anon = createClient(url, publishableKey, opts);

async function makeUser(label: string, role: "developer" | "client") {
  const email = `rls-${runId}-${label}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { role, display_name: `Teste ${label}`, age_declared: true, terms_version: "rls-test" },
  });
  if (error || !data.user) throw new Error(`createUser ${label}: ${error?.message}`);
  ids.push(data.user.id);
  return { id: data.user.id, email };
}

async function signIn(email: string): Promise<SupabaseClient> {
  const client = createClient(url, publishableKey, opts);
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`sign-in failed: ${error.message}`);
  return client;
}

const TABLES = ["badges", "xp_events", "user_badges", "challenges", "gamification_freezes"];

let dev: SupabaseClient;
let devId: string;
let other: SupabaseClient;
let client: SupabaseClient;

beforeAll(async () => {
  const probe = await admin.from("badges").select("code").limit(1);
  if (probe.error) throw new Error(`Gamification migration not applied (${probe.error.code}: ${probe.error.message}).`);
  const d = await makeUser("d", "developer");
  const o = await makeUser("o", "developer");
  const c = await makeUser("c", "client");
  devId = d.id;
  dev = await signIn(d.email);
  other = await signIn(o.email);
  client = await signIn(c.email);
}, 90_000);

afterAll(async () => {
  for (const id of ids) await admin.auth.admin.deleteUser(id);
}, 90_000);

describe("privileges the real project grants", () => {
  it("service_role can read every gamification table", async () => {
    for (const table of TABLES) {
      const { error } = await admin.from(table).select("*").limit(1);
      expect(error, table).toBeNull();
    }
  });

  it("the badge catalog is public with the 10 initial badges", async () => {
    const { data, error } = await anon.from("badges").select("code");
    expect(error).toBeNull();
    expect(data).toHaveLength(10);
  });

  it("visitors cannot read XP, challenges or freezes, and cannot call the functions", async () => {
    for (const table of ["xp_events", "challenges", "gamification_freezes"]) {
      const { error } = await anon.from(table).select("*").limit(1);
      expect(error?.code, table).toBe("42501");
    }
    const { error } = await anon.rpc("my_progress");
    expect(error?.code).toBe("42501");
  });

  it("nobody writes the tables or calls the internal functions through the API", async () => {
    for (const table of TABLES) {
      const { error } = await dev.from(table).insert({});
      expect(error, table).not.toBeNull();
    }
    for (const fn of ["gamification_sync", "gamification_facts", "gamification_earned_badges"]) {
      const { error } = await dev.rpc(fn, { p_user: devId });
      expect(error?.code, fn).toBe("42501");
    }
  });

  it("only administrators with 2FA use the admin functions", async () => {
    const calls = [
      dev.rpc("create_challenge", {
        p_title: "Desafio de teste",
        p_description: "Descrição de teste do desafio.",
        p_condition: "contracts_completed",
        p_target: 1,
        p_starts_at: new Date().toISOString(),
        p_ends_at: new Date(Date.now() + 86_400_000).toISOString(),
        p_reward_xp: 10,
      }),
      dev.rpc("reverse_xp_event", { p_event: randomUUID(), p_reason: "Motivo suficientemente longo." }),
      dev.rpc("freeze_gamification", { p_user: devId, p_reason: "Motivo suficientemente longo." }),
      dev.rpc("end_challenge", { p_id: randomUUID() }),
    ];
    for (const { error } of await Promise.all(calls)) expect(error?.code).toBe("42501");
  });
});

describe("progress through the real triggers", () => {
  it("a new developer starts at level 1; a completed profile earns 50 XP and a badge", async () => {
    const start = await dev.rpc("my_progress");
    expect(start.error).toBeNull();
    expect(start.data).toMatchObject({ xp: 0, level: 1, next_level_at: 100, frozen: false });

    const bio = "Desenvolvedora em início de carreira, testando o perfil.";
    const update = await dev.from("profiles").update({ bio, is_public: true }).eq("id", devId);
    expect(update.error).toBeNull();

    const after = await dev.rpc("my_progress");
    expect(after.data).toMatchObject({ xp: 50, level: 1 });
    const badges = await dev.from("user_badges").select("badge_code");
    expect(badges.data).toEqual([{ badge_code: "profile_complete" }]);
  });

  it("XP is private: another person and visitors see nothing", async () => {
    const mine = await dev.from("xp_events").select("kind");
    expect(mine.data).toHaveLength(1);
    const theirs = await other.from("xp_events").select("kind").eq("user_id", devId);
    expect(theirs.data).toHaveLength(0);
  });

  it("a badge becomes public only when the person chooses to show it", async () => {
    const before = await anon.from("user_badges").select("badge_code").eq("user_id", devId);
    expect(before.data).toHaveLength(0);

    const show = await dev.rpc("set_badge_visibility", { p_badge: "profile_complete", p_public: true });
    expect(show.error).toBeNull();
    const shown = await anon.from("user_badges").select("badge_code, badges(name)").eq("user_id", devId);
    expect(shown.data).toHaveLength(1);

    const stranger = await other.rpc("set_badge_visibility", { p_badge: "profile_complete", p_public: false });
    expect(stranger.error).not.toBeNull();
  });

  it("a contractor never earns XP", async () => {
    const { data, error } = await client.rpc("my_progress");
    expect(error).toBeNull();
    expect(data).toMatchObject({ xp: 0, level: 1 });
  });
});
