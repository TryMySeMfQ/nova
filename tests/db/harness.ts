/**
 * Local Postgres (PGlite) harness for database tests. No Docker needed.
 *
 * It recreates the small part of Supabase the migrations rely on (roles, the
 * auth schema, auth.uid(), auth.jwt()), applies every file in
 * supabase/migrations in order, and lets tests run queries "as" a role with
 * given JWT claims, exactly like PostgREST does.
 *
 * Limits: it checks our SQL, grants and RLS. It does not check Supabase Auth
 * itself, PostgREST, or project-level settings; tests/rls does that remotely.
 */
import { PGlite } from "@electric-sql/pglite";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";

export type Db = PGlite;

const SUPABASE_STUBS = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin;

  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    raw_user_meta_data jsonb
  );
  create function auth.uid() returns uuid language sql stable as $$
    select coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
    )::uuid
  $$;
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(
      nullif(current_setting('request.jwt.claim', true), ''),
      nullif(current_setting('request.jwt.claims', true), '')
    )::jsonb
  $$;

  -- Minimal Supabase Storage: enough for bucket rows and storage.objects policies.
  create schema storage;
  create table storage.buckets (
    id text primary key,
    name text not null,
    public boolean not null default false,
    file_size_limit bigint,
    allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text not null
  );
  alter table storage.objects enable row level security;
  grant usage on schema storage to anon, authenticated, service_role;
  grant select, insert, update, delete on storage.objects to authenticated, service_role;

  grant usage on schema auth to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
`;

export async function newDb(): Promise<Db> {
  const db = new PGlite();
  await db.exec(SUPABASE_STUBS);
  const files = readdirSync("supabase/migrations")
    .filter((name) => name.endsWith(".sql"))
    .sort();
  for (const file of files) {
    try {
      await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
    } catch (error) {
      throw new Error(`Migration ${file} failed: ${(error as Error).message}`);
    }
  }
  return db;
}

type Who =
  | { role: "anon" }
  | { role: "service_role" }
  | { role: "authenticated"; sub: string; aal?: "aal1" | "aal2" };

/** Runs `fn` with the given database role and JWT claims, then resets the role. */
export async function as<T>(db: Db, who: Who, fn: (db: Db) => Promise<T>): Promise<T> {
  await db.exec("reset role");
  const claims =
    who.role === "authenticated"
      ? { sub: who.sub, role: "authenticated", aal: who.aal ?? "aal1" }
      : { role: who.role };
  await db.query("select set_config('request.jwt.claims', $1, false), set_config('request.jwt.claim.sub', $2, false)", [
    JSON.stringify(claims),
    who.role === "authenticated" ? who.sub : "",
  ]);
  await db.exec(`set role ${who.role}`);
  try {
    return await fn(db);
  } finally {
    await db.exec("reset role");
  }
}

export const user = (sub: string, aal: "aal1" | "aal2" = "aal1"): Who => ({
  role: "authenticated",
  sub,
  aal,
});

export async function addUser(
  db: Db,
  opts: { email: string; role: "developer" | "client"; name?: string },
): Promise<string> {
  const id = randomUUID();
  await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3::jsonb)", [
    id,
    opts.email,
    JSON.stringify({
      role: opts.role,
      display_name: opts.name ?? opts.email.split("@")[0],
      age_declared: true,
      terms_version: "test",
    }),
  ]);
  return id;
}

export async function makeStaff(db: Db, userId: string, role: "moderator" | "administrator") {
  await db.query("insert into public.staff_members (user_id, role) values ($1, $2)", [userId, role]);
}

/** Error code of a failed query, or null if it succeeded. */
export async function failureOf(promise: Promise<unknown>): Promise<{ code?: string; message: string } | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    const e = error as { code?: string; message: string };
    return { code: e.code, message: e.message };
  }
}
