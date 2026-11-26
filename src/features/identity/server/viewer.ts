import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { AccountRole } from "../constants";

export type StaffRole = "moderator" | "administrator";

export type Viewer = {
  id: string;
  email: string | null;
  role: AccountRole;
  displayName: string;
  staffRole: StaffRole | null;
  /** Authenticator assurance level of the current session. */
  aal: "aal1" | "aal2";
};

/**
 * The signed-in user with their account role and staff role, or null.
 * Identity comes from validated JWT claims. Reads cookies: call inside <Suspense>.
 */
export async function getViewer(): Promise<Viewer | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;

  const [profile, staff] = await Promise.all([
    supabase.from("profiles").select("role, display_name").eq("id", claims.sub).maybeSingle(),
    supabase.from("staff_members").select("role").eq("user_id", claims.sub).maybeSingle(),
  ]);
  if (!profile.data) return null;

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    role: profile.data.role as AccountRole,
    displayName: profile.data.display_name as string,
    staffRole: (staff.data?.role as StaffRole | undefined) ?? null,
    aal: (claims as { aal?: string }).aal === "aal2" ? "aal2" : "aal1",
  };
}

export async function requireViewer(nextPath: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(`/entrar?next=${encodeURIComponent(nextPath)}`);
  return viewer;
}

/** Signed in as a contractor (client account). Others are sent away. */
export async function requireClient(nextPath: string): Promise<Viewer> {
  const viewer = await requireViewer(nextPath);
  if (viewer.role !== "client") redirect("/projetos");
  return viewer;
}

export async function requireDeveloper(nextPath: string): Promise<Viewer> {
  const viewer = await requireViewer(nextPath);
  if (viewer.role !== "developer") redirect("/meus-projetos");
  return viewer;
}

/**
 * Staff area. Requires a staff role AND a two-factor session; the database
 * enforces the same rule (has_staff_access), this only improves the UX.
 */
export async function requireStaff(
  nextPath: string,
  allowed: StaffRole[] = ["moderator", "administrator"],
): Promise<Viewer> {
  const viewer = await requireViewer(nextPath);
  if (!viewer.staffRole || !allowed.includes(viewer.staffRole)) redirect("/");
  if (viewer.aal !== "aal2") redirect(`/conta/seguranca?next=${encodeURIComponent(nextPath)}`);
  return viewer;
}
