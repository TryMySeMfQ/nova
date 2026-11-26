import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Static guard for the identity migration. It does NOT replace running the
// RLS integration tests (npm run test:rls), but it catches accidental removal
// of the main security properties in code review and CI.
const file = readdirSync("supabase/migrations").find((name) => name.endsWith("_identity_profiles.sql"));
const sql = file ? readFileSync(`supabase/migrations/${file}`, "utf8") : "";
const normalized = sql.replace(/--.*$/gm, "").replace(/\s+/g, " ").toLowerCase();

describe("identity migration (static checks)", () => {
  it("exists", () => {
    expect(file).toBeDefined();
  });

  it("enables RLS on every table it creates", () => {
    const tables = [...normalized.matchAll(/create table public\.(\w+)/g)].map((m) => m[1]);
    expect(tables.sort()).toEqual(["profile_private", "profiles"]);
    for (const table of tables) {
      expect(normalized).toContain(`alter table public.${table} enable row level security`);
    }
  });

  it("defines no INSERT or DELETE policies (clients cannot create or delete rows)", () => {
    expect(normalized).not.toMatch(/create policy \w+ on public\.\w+ for (insert|delete|all)/);
  });

  it("limits updates to display_name, bio and is_public (role and id stay immutable)", () => {
    expect(normalized).toContain("grant update (display_name, bio, is_public) on public.profiles to authenticated");
    expect(normalized).not.toMatch(/grant update on public\.profiles/);
    expect(normalized).not.toMatch(/grant (insert|delete|all)/);
  });

  it("revokes default privileges before granting", () => {
    expect(normalized).toContain("revoke all on public.profiles from anon, authenticated");
    expect(normalized).toContain("revoke all on public.profile_private from anon, authenticated");
  });

  it("hides profile_private from visitors", () => {
    expect(normalized).not.toMatch(/grant select on public\.profile_private to [^;]*anon/);
  });

  it("uses a safe SECURITY DEFINER trigger (fixed search_path, not callable by API roles)", () => {
    expect(normalized).toContain("security definer");
    expect(normalized).toMatch(/security definer set search_path = ''/);
    expect(normalized).toContain("revoke all on function public.handle_new_user() from public, anon, authenticated");
  });

  it("enforces 18+ declaration and role validation in the database", () => {
    expect(normalized).toContain("age declaration is required");
    expect(normalized).toContain("invalid account role");
  });

  it("only allows developer profiles to be public", () => {
    expect(normalized).toContain("check (role = 'developer' or is_public = false)");
  });

  it("grants table privileges to service_role in a separate migration, and only to service_role", () => {
    const grantFile = readdirSync("supabase/migrations").find((name) =>
      name.endsWith("_grant_service_role_identity.sql"),
    );
    expect(grantFile).toBeDefined();
    const grantSql = readFileSync(`supabase/migrations/${grantFile}`, "utf8")
      .replace(/--.*$/gm, "")
      .replace(/\s+/g, " ")
      .toLowerCase();
    const grants = [...grantSql.matchAll(/grant [^;]+;/g)].map((m) => m[0]);
    expect(grants.length).toBeGreaterThan(0);
    for (const grant of grants) {
      expect(grant).toMatch(/ to service_role;$/);
      expect(grant).not.toMatch(/anon|authenticated|public;/);
    }
  });

  it("evaluates auth.uid() once per statement in policies", () => {
    expect(normalized).toContain("(select auth.uid())");
    expect(normalized).not.toMatch(/= auth\.uid\(\)/);
  });
});
