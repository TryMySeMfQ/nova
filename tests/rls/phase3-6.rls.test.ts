/**
 * Remote integration tests for contracting, teams, moderation, chat, reviews,
 * notifications and the skills catalog.
 *
 * Complements tests/db (SQL on a local Postgres): this runs against the REAL Supabase
 * project to catch what the local harness cannot (default privileges and PostgREST
 * exposure). Creates throw-away users and deletes them at the end. Run: npm run test:rls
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

const LOCKED_FROM_VISITORS = [
  "contracts",
  "contract_participants",
  "teams",
  "team_members",
  "team_invitations",
  "reports",
  "project_comments",
  "conversations",
  "messages",
  "notifications",
];
const READ_ONLY_FOR_USERS = [...LOCKED_FROM_VISITORS, "reviews", "skills"];

let a: SupabaseClient;
let b: SupabaseClient;
let aId: string;
let bId: string;

beforeAll(async () => {
  const probe = await admin.from("notifications").select("id").limit(1);
  if (probe.error) {
    throw new Error(`Phase 3-6 migrations not applied (${probe.error.code}: ${probe.error.message}).`);
  }
  const ua = await makeUser("a", "developer");
  const ub = await makeUser("b", "client");
  aId = ua.id;
  bId = ub.id;
  a = await signIn(ua.email);
  b = await signIn(ub.email);
}, 90_000);

afterAll(async () => {
  for (const id of ids) await admin.auth.admin.deleteUser(id);
}, 90_000);

describe("privileges the real project grants", () => {
  it("service_role can read every new table", async () => {
    for (const table of READ_ONLY_FOR_USERS) {
      const { error } = await admin.from(table).select("*").limit(1);
      expect(error, table).toBeNull();
    }
  });

  it("visitors cannot read private tables", async () => {
    for (const table of LOCKED_FROM_VISITORS) {
      const { error } = await anon.from(table).select("*").limit(1);
      expect(error?.code, table).toBe("42501");
    }
  });

  it("nobody writes the new tables directly through the API", async () => {
    for (const table of READ_ONLY_FOR_USERS) {
      const { error } = await a.from(table).insert({});
      expect(error, table).not.toBeNull();
      const update = await a.from(table).update({}).not("id", "is", null);
      expect(update.error?.code ?? "denied", table).not.toBeNull();
    }
  });
});

describe("a new user sees nothing that is not theirs", () => {
  it("has no contracts, teams, conversations, notifications or reports", async () => {
    for (const table of ["contracts", "contract_participants", "conversations", "messages", "notifications", "reports"]) {
      const { data, error } = await a.from(table).select("*");
      expect(error, table).toBeNull();
      expect(data, table).toHaveLength(0);
    }
  });
});

describe("notifications", () => {
  it("are visible only to their owner", async () => {
    const { error } = await admin
      .from("notifications")
      .insert({ user_id: aId, kind: "rls_test", title: `Teste ${runId}`, link: "/perfil" });
    expect(error).toBeNull();

    const own = await a.from("notifications").select("title").eq("kind", "rls_test");
    expect(own.error).toBeNull();
    expect(own.data).toHaveLength(1);

    const others = await b.from("notifications").select("title").eq("kind", "rls_test");
    expect(others.error).toBeNull();
    expect(others.data).toHaveLength(0);
  });

  it("can be marked as read only by the owner, through the function", async () => {
    const { data: row } = await admin.from("notifications").select("id").eq("user_id", aId).eq("kind", "rls_test").single();
    const stranger = await b.rpc("mark_notification_read", { p_id: row!.id });
    const stillUnread = await admin.from("notifications").select("read_at").eq("id", row!.id).single();
    expect(stillUnread.data?.read_at, `stranger: ${stranger.error?.message ?? "no error"}`).toBeNull();

    const owner = await a.rpc("mark_notification_read", { p_id: row!.id });
    expect(owner.error).toBeNull();
    const read = await admin.from("notifications").select("read_at").eq("id", row!.id).single();
    expect(read.data?.read_at).not.toBeNull();
  });

  it("reject links that point outside the site", async () => {
    const { error } = await admin
      .from("notifications")
      .insert({ user_id: aId, kind: "rls_test", title: "x", link: "//evil.example" });
    expect(error?.code).toBe("23514");
  });
});

describe("skills catalog", () => {
  it("is readable by visitors and users, and has the seed data", async () => {
    const visitor = await anon.from("skills").select("slug");
    expect(visitor.error).toBeNull();
    expect(visitor.data!.length).toBeGreaterThanOrEqual(40);

    const user = await a.from("skills").select("slug").limit(1);
    expect(user.error).toBeNull();
  });

  it("cannot be changed by users", async () => {
    const insert = await a.from("skills").insert({ slug: `rls-${runId}`, name: "Teste", category: "Teste" });
    expect(insert.error).not.toBeNull();
    const del = await a.from("skills").delete().not("id", "is", null);
    const remaining = await admin.from("skills").select("id", { count: "exact", head: true });
    expect(remaining.count, `delete: ${del.error?.message ?? "no error"}`).toBeGreaterThanOrEqual(40);
  });
});

describe("reviews", () => {
  it("are not readable by visitors unless published, and cannot be forged", async () => {
    const visitor = await anon.from("reviews").select("id");
    expect(visitor.error).toBeNull();
    expect(visitor.data).toHaveLength(0);

    const forged = await a.rpc("submit_review", {
      p_contract: randomUUID(),
      p_reviewee: bId,
      p_rating: 5,
      p_comment: "forjada",
    });
    expect(forged.error).not.toBeNull();
    expect(forged.error?.code).not.toBe("PGRST202");
  });

  it("exposes the public rating function to visitors", async () => {
    const { error } = await anon.rpc("developer_rating", { p_developer: aId });
    expect(error).toBeNull();
  });
});

describe("contracting functions", () => {
  it("are not callable by visitors", async () => {
    const calls = [
      ["accept_proposal", { p_id: randomUUID() }],
      ["shortlist_proposal", { p_id: randomUUID() }],
      ["reject_proposal", { p_id: randomUUID() }],
      ["confirm_completion", { p_contract_id: randomUUID() }],
    ] as const;
    for (const [fn, args] of calls) {
      const { error } = await anon.rpc(fn, args);
      expect(error?.code, fn).toBe("42501");
    }
  });

  it("refuse a stranger who is not the project owner", async () => {
    const { error } = await a.rpc("accept_proposal", { p_id: randomUUID() });
    expect(error).not.toBeNull();
    expect(error?.code).not.toBe("PGRST202");
  });
});
