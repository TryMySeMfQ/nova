/**
 * RLS integration tests for the identity migration.
 *
 * Runs against the REAL Supabase project configured in .env.local, creating
 * a few throw-away users (emails rls-<runId>-*@example.com) and deleting them
 * at the end. Run with:  npm run test:rls
 *
 * Requires supabase/migrations/*_identity_profiles.sql to be applied first.
 * Not part of `npm test` or CI (needs secrets and a database).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

const runId = randomUUID().slice(0, 8);
const password = `Rls-${randomUUID()}`;
const createdUserIds: string[] = [];

const admin = createClient(url, secretKey, noSession);
const anon = createClient(url, publishableKey, noSession);

const meta = (overrides: Record<string, unknown> = {}) => ({
  role: "developer",
  display_name: "Pessoa de Teste",
  age_declared: true,
  terms_version: "rls-test",
  ...overrides,
});

async function createUser(label: string, metadata: Record<string, unknown>) {
  const email = `rls-${runId}-${label}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: metadata,
  });
  if (data?.user) createdUserIds.push(data.user.id);
  return { id: data?.user?.id as string, email, error };
}

async function signedIn(email: string): Promise<SupabaseClient> {
  const client = createClient(url, publishableKey, noSession);
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`sign-in failed for test user: ${error.message}`);
  return client;
}

let devA: { id: string; email: string };
let clientB: { id: string; email: string };
let devC: { id: string; email: string };
let asA: SupabaseClient;
let asB: SupabaseClient;
let asC: SupabaseClient;

beforeAll(async () => {
  const probe = await admin.from("profiles").select("id").limit(1);
  if (probe.error) {
    throw new Error(
      `The identity migration does not seem to be applied (${probe.error.code}: ${probe.error.message}). ` +
        "Apply supabase/migrations/*_identity_profiles.sql to the dev project first.",
    );
  }

  const a = await createUser("a", meta({ display_name: "Dev A" }));
  const b = await createUser("b", meta({ role: "client", display_name: "Cliente B" }));
  const c = await createUser("c", meta({ display_name: "Dev C" }));
  for (const u of [a, b, c]) expect(u.error).toBeNull();
  devA = a;
  clientB = b;
  devC = c;

  // Dev C opts out of being public (done by the owner would also work; admin keeps setup simple).
  await admin.from("profiles").update({ is_public: false }).eq("id", c.id);

  asA = await signedIn(a.email);
  asB = await signedIn(b.email);
  asC = await signedIn(c.email);
}, 60_000);

afterAll(async () => {
  for (const id of createdUserIds) {
    await admin.auth.admin.deleteUser(id);
  }
}, 60_000);

describe("profile creation by the sign-up trigger", () => {
  it("creates a public developer profile and a private client profile", async () => {
    const { data: a } = await admin.from("profiles").select("*").eq("id", devA.id).single();
    const { data: b } = await admin.from("profiles").select("*").eq("id", clientB.id).single();
    expect(a).toMatchObject({ role: "developer", display_name: "Dev A", is_public: true });
    expect(b).toMatchObject({ role: "client", display_name: "Cliente B", is_public: false });
  });

  it("records the self-declared age and the terms version, privately", async () => {
    const { data } = await admin.from("profile_private").select("*").eq("user_id", devA.id).single();
    expect(data?.terms_version).toBe("rls-test");
    expect(data?.age_declared_at).toBeTruthy();
  });

  it.each([
    ["without the 18+ declaration", { age_declared: undefined }],
    ["with age_declared=false", { age_declared: false }],
    ["with age_declared as a string", { age_declared: "yes" }],
    ["with an admin role", { role: "admin" }],
    ["without a role", { role: undefined }],
    ["with a too-short display name", { display_name: "A" }],
    ["without a terms version", { terms_version: "" }],
  ])("rejects a sign-up %s, even when the Auth API is called directly", async (_label, overrides) => {
    const { error, id } = await createUser(`bad-${randomUUID().slice(0, 6)}`, meta(overrides));
    expect(error).not.toBeNull();
    expect(id).toBeUndefined();
  });
});

describe("reading profiles", () => {
  it("visitors can read a public developer profile", async () => {
    const { data } = await anon.from("profiles").select("id, display_name").eq("id", devA.id);
    expect(data).toEqual([{ id: devA.id, display_name: "Dev A" }]);
  });

  it("visitors cannot read a client profile", async () => {
    const { data } = await anon.from("profiles").select("id").eq("id", clientB.id);
    expect(data).toEqual([]);
  });

  it("visitors cannot read a developer profile set to private", async () => {
    const { data } = await anon.from("profiles").select("id").eq("id", devC.id);
    expect(data).toEqual([]);
  });

  it("other signed-in users cannot read a private profile either", async () => {
    const { data } = await asA.from("profiles").select("id").eq("id", devC.id);
    expect(data).toEqual([]);
  });

  it("owners can read their own profile even when private", async () => {
    const own = await asC.from("profiles").select("id").eq("id", devC.id);
    expect(own.data).toEqual([{ id: devC.id }]);
    const ownClient = await asB.from("profiles").select("id").eq("id", clientB.id);
    expect(ownClient.data).toEqual([{ id: clientB.id }]);
  });

  it("a listing query as a visitor returns only public developer profiles of this run", async () => {
    const { data } = await anon.from("profiles").select("id, role, is_public").like("display_name", "%").limit(1000);
    for (const row of data ?? []) {
      expect(row.role).toBe("developer");
      expect(row.is_public).toBe(true);
    }
  });
});

describe("private records (profile_private)", () => {
  it("visitors have no access at all", async () => {
    const { data, error } = await anon.from("profile_private").select("*");
    expect(data ?? []).toEqual([]);
    expect(error?.code).toBe("42501");
  });

  it("owners can read only their own row", async () => {
    const own = await asA.from("profile_private").select("user_id");
    expect(own.data).toEqual([{ user_id: devA.id }]);
  });

  it("nobody can write through the API", async () => {
    const update = await asA.from("profile_private").update({ terms_version: "hacked" }).eq("user_id", devA.id);
    expect(update.error?.code).toBe("42501");
    const insert = await asA.from("profile_private").insert({
      user_id: devA.id,
      age_declared_at: new Date().toISOString(),
      terms_version: "x",
      terms_accepted_at: new Date().toISOString(),
    });
    expect(insert.error?.code).toBe("42501");
    const del = await asA.from("profile_private").delete().eq("user_id", devA.id);
    expect(del.error?.code).toBe("42501");
  });
});

describe("writing profiles", () => {
  it("owners can update their display name, bio and visibility", async () => {
    const { data, error } = await asA
      .from("profiles")
      .update({ display_name: "Dev A Atualizada", bio: "Minha bio", is_public: true })
      .eq("id", devA.id)
      .select("display_name, bio");
    expect(error).toBeNull();
    expect(data).toEqual([{ display_name: "Dev A Atualizada", bio: "Minha bio" }]);
  });

  it("making a profile private hides it from visitors", async () => {
    await asA.from("profiles").update({ is_public: false }).eq("id", devA.id);
    const hidden = await anon.from("profiles").select("id").eq("id", devA.id);
    expect(hidden.data).toEqual([]);
    await asA.from("profiles").update({ is_public: true }).eq("id", devA.id);
    const visible = await anon.from("profiles").select("id").eq("id", devA.id);
    expect(visible.data).toEqual([{ id: devA.id }]);
  });

  it("a user cannot edit someone else's profile (no rows affected, row unchanged)", async () => {
    const { data } = await asA.from("profiles").update({ display_name: "Invadido" }).eq("id", clientB.id).select("id");
    expect(data ?? []).toEqual([]);
    const { data: row } = await admin.from("profiles").select("display_name").eq("id", clientB.id).single();
    expect(row?.display_name).toBe("Cliente B");
  });

  it("visitors cannot update anything", async () => {
    const { error } = await anon.from("profiles").update({ display_name: "Anon" }).eq("id", devA.id);
    expect(error?.code).toBe("42501");
  });

  it("the role can never be changed by the user", async () => {
    const { error } = await asA.from("profiles").update({ role: "client" }).eq("id", devA.id);
    expect(error?.code).toBe("42501");
    const { data } = await admin.from("profiles").select("role").eq("id", devA.id).single();
    expect(data?.role).toBe("developer");
  });

  it("the id can never be changed by the user", async () => {
    const { error } = await asA.from("profiles").update({ id: randomUUID() }).eq("id", devA.id);
    expect(error?.code).toBe("42501");
  });

  it("a company may opt in to a public profile (D-85) and a visitor then reads it; turning it private hides it again", async () => {
    const publish = await asB.from("profiles").update({ is_public: true }).eq("id", clientB.id);
    expect(publish.error).toBeNull();
    const seen = await anon.from("profiles").select("id").eq("id", clientB.id);
    expect(seen.data).toHaveLength(1);
    const hide = await asB.from("profiles").update({ is_public: false }).eq("id", clientB.id);
    expect(hide.error).toBeNull();
    const gone = await anon.from("profiles").select("id").eq("id", clientB.id);
    expect(gone.data).toHaveLength(0);
  });

  it("enforces display name and bio limits", async () => {
    const short = await asA.from("profiles").update({ display_name: "x" }).eq("id", devA.id);
    expect(short.error?.code).toBe("23514");
    const longBio = await asA.from("profiles").update({ bio: "x".repeat(501) }).eq("id", devA.id);
    expect(longBio.error?.code).toBe("23514");
  });

  it("users cannot create profiles or delete them through the API", async () => {
    const insert = await asA.from("profiles").insert({ id: randomUUID(), role: "developer", display_name: "Fantasma" });
    expect(insert.error?.code).toBe("42501");
    const del = await asA.from("profiles").delete().eq("id", devA.id);
    expect(del.error?.code).toBe("42501");
    const { data } = await admin.from("profiles").select("id").eq("id", devA.id);
    expect(data).toHaveLength(1);
  });
});
