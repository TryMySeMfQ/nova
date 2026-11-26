/**
 * Remote integration tests for staff, projects and proposals.
 *
 * Complements tests/db (which runs the SQL on a local Postgres): this runs against
 * the REAL Supabase project to catch what the local harness cannot, such as default
 * privileges, PostgREST exposure of the functions, and real two-factor sessions.
 *
 * Creates throw-away users and deletes them at the end. Run: npm run test:rls
 * Requires the staff and projects migrations to be applied.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { totp } from "../support/totp";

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

let client: SupabaseClient;
let other: SupabaseClient;
let dev: SupabaseClient;
let dev2: SupabaseClient;
let staff: SupabaseClient;
let staffId: string;
let clientId: string;
let devId: string;
let projectId: string;

beforeAll(async () => {
  const probe = await admin.from("projects").select("id").limit(1);
  if (probe.error) {
    throw new Error(
      `Projects migration not applied or service_role without privileges (${probe.error.code}: ${probe.error.message}).`,
    );
  }
  const c = await makeUser("c", "client");
  const o = await makeUser("o", "client");
  const d = await makeUser("d", "developer");
  const d2 = await makeUser("d2", "developer");
  const s = await makeUser("s", "client");
  clientId = c.id;
  devId = d.id;
  staffId = s.id;
  await admin.from("staff_members").insert({ user_id: s.id, role: "moderator" });

  client = await signIn(c.email);
  other = await signIn(o.email);
  dev = await signIn(d.email);
  dev2 = await signIn(d2.email);
  staff = await signIn(s.email);
}, 90_000);

afterAll(async () => {
  for (const id of ids) await admin.auth.admin.deleteUser(id);
}, 90_000);

const newProject = (c: SupabaseClient) =>
  c.rpc("create_project", {
    p_title: `Projeto de teste ${runId}`,
    p_description: "Descrição de teste com mais de vinte caracteres para validar.",
    p_min_cents: 100000,
    p_max_cents: 200000,
    p_payment_note: null,
    p_slots: 1,
  });

describe("privileges the real project grants", () => {
  it("service_role can read the new tables", async () => {
    for (const table of ["staff_members", "audit_log", "projects", "project_reviews", "proposals"]) {
      const { error } = await admin.from(table).select("*").limit(1);
      expect(error, table).toBeNull();
    }
  });
  it("visitors cannot read staff, audit, reviews or proposals", async () => {
    for (const table of ["staff_members", "audit_log", "project_reviews", "proposals"]) {
      const { error } = await anon.from(table).select("*").limit(1);
      expect(error?.code, table).toBe("42501");
    }
  });
  it("nobody can write the tables directly through the API", async () => {
    const insert = await client.from("projects").insert({ owner_id: clientId, title: "x", description: "y" });
    expect(insert.error?.code).toBe("42501");
    const update = await client.from("projects").update({ status: "published" }).eq("owner_id", clientId);
    expect(update.error?.code).toBe("42501");
  });
});

describe("project lifecycle through the real API", () => {
  it("a client creates a draft; developers and visitors cannot create projects", async () => {
    const created = await newProject(client);
    expect(created.error).toBeNull();
    projectId = created.data as string;
    expect((await newProject(dev)).error?.code).toBe("42501");
    expect((await newProject(anon)).error).not.toBeNull();
  });

  it("a draft is private to its owner", async () => {
    expect((await anon.from("projects").select("id").eq("id", projectId)).data).toEqual([]);
    expect((await dev.from("projects").select("id").eq("id", projectId)).data).toEqual([]);
    expect((await other.from("projects").select("id").eq("id", projectId)).data).toEqual([]);
    expect((await client.from("projects").select("id").eq("id", projectId)).data).toEqual([{ id: projectId }]);
  });

  it("only the owner can submit it", async () => {
    expect((await other.rpc("submit_project", { p_id: projectId })).error?.message).toMatch(/project_not_found/);
    expect((await client.rpc("submit_project", { p_id: projectId })).error).toBeNull();
  });

  it("staff WITHOUT two-factor cannot review or even see the queue", async () => {
    expect((await staff.rpc("review_project", { p_id: projectId, p_approve: true, p_note: null })).error?.code).toBe("42501");
    expect((await staff.from("projects").select("id").eq("id", projectId)).data).toEqual([]);
  });

  it("after a real TOTP enrollment the same staff member can review", async () => {
    const enroll = await staff.auth.mfa.enroll({ factorType: "totp", friendlyName: `rls-${runId}`, issuer: "Nova" });
    expect(enroll.error).toBeNull();
    const verify = await staff.auth.mfa.challengeAndVerify({
      factorId: enroll.data!.id,
      code: totp(enroll.data!.totp.secret),
    });
    expect(verify.error).toBeNull();

    const aal = await staff.auth.mfa.getAuthenticatorAssuranceLevel();
    expect(aal.data?.currentLevel).toBe("aal2");

    expect((await staff.from("projects").select("id").eq("id", projectId)).data).toEqual([{ id: projectId }]);
    expect((await staff.rpc("review_project", { p_id: projectId, p_approve: true, p_note: null })).error).toBeNull();
  });

  it("the approved project is public, and the decision is audited", async () => {
    expect((await anon.from("projects").select("id, status").eq("id", projectId)).data).toEqual([
      { id: projectId, status: "published" },
    ]);
    const { data } = await admin.from("audit_log").select("action, actor_id").eq("target_id", projectId);
    expect(data).toEqual([{ action: "project.approve", actor_id: staffId }]);
  });
});

describe("proposals through the real API", () => {
  let proposalId: string;
  const message = "Tenho experiência e posso entregar este projeto em poucas semanas.";

  it("a developer proposes; a client cannot", async () => {
    const sent = await dev.rpc("send_proposal", { p_project_id: projectId, p_message: message });
    expect(sent.error).toBeNull();
    proposalId = sent.data as string;
    expect((await other.rpc("send_proposal", { p_project_id: projectId, p_message: message })).error?.code).toBe("42501");
  });

  it("a second active proposal from the same developer is refused", async () => {
    expect((await dev.rpc("send_proposal", { p_project_id: projectId, p_message: message })).error?.message).toMatch(/already_proposed/);
  });

  it("only the author and the project owner can read it", async () => {
    expect((await dev.from("proposals").select("id").eq("id", proposalId)).data).toEqual([{ id: proposalId }]);
    expect((await client.from("proposals").select("id").eq("id", proposalId)).data).toEqual([{ id: proposalId }]);
    expect((await dev2.from("proposals").select("id").eq("id", proposalId)).data).toEqual([]);
    expect((await other.from("proposals").select("id").eq("id", proposalId)).data).toEqual([]);
  });

  it("the owner can see the proposer's profile even if it is private", async () => {
    await admin.from("profiles").update({ is_public: false }).eq("id", devId);
    const { data } = await client.from("profiles").select("id, display_name").eq("id", devId);
    expect(data).toHaveLength(1);
    expect((await other.from("profiles").select("id").eq("id", devId)).data).toEqual([]);
  });

  it("the author can withdraw once", async () => {
    expect((await dev2.rpc("withdraw_proposal", { p_id: proposalId })).error?.message).toMatch(/proposal_not_found/);
    expect((await dev.rpc("withdraw_proposal", { p_id: proposalId })).error).toBeNull();
    expect((await dev.rpc("withdraw_proposal", { p_id: proposalId })).error?.message).toMatch(/invalid_state/);
  });
});
