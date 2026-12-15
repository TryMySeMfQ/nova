import "server-only";
import type { ExperienceLevel } from "@/features/identity/constants";
import type { Skill } from "@/features/skills/server/queries";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "../schemas";
import type { ProjectStatus, ProposalStatus } from "../status";

export const PAGE_SIZE = 12;

export type ProjectRow = {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  remuneration_min_cents: number;
  remuneration_max_cents: number;
  payment_note: string | null;
  slots: number;
  modality: "individual" | "team";
  status: ProjectStatus;
  submitted_at: string | null;
  published_at: string | null;
  created_at: string;
  deadline: string | null;
  difficulty: ExperienceLevel | null;
};

const COLUMNS =
  "id, owner_id, title, description, remuneration_min_cents, remuneration_max_cents, payment_note, slots, modality, status, submitted_at, published_at, created_at, deadline, difficulty";

export type ListFilters = {
  q?: string;
  minCents?: number;
  skillSlugs?: string[];
  difficulty?: ExperienceLevel | null;
  deadlineBefore?: string | null;
  favoritesOnly?: boolean;
  page: number;
};

export type PublishedProjectRow = ProjectRow & { skills: Skill[] };

/**
 * Published projects, with every filter of D-108 (issue #20). `null` means the search could
 * not run (a database error), distinct from a real empty result.
 */
export async function listPublishedProjects(filters: ListFilters): Promise<{ items: PublishedProjectRow[]; total: number } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_published_projects", {
    p_q: filters.q ?? null,
    p_min_cents: filters.minCents ?? null,
    p_skill_slugs: filters.skillSlugs ?? [],
    p_difficulty: filters.difficulty ?? null,
    p_deadline_before: filters.deadlineBefore ?? null,
    p_favorites_only: filters.favoritesOnly ?? false,
    p_limit: PAGE_SIZE,
    p_offset: (filters.page - 1) * PAGE_SIZE,
  });
  if (error || !Array.isArray(data)) return null;
  const rows = data as (PublishedProjectRow & { total_count: number | string })[];
  return { items: rows, total: rows.length > 0 ? Number(rows[0].total_count) : 0 };
}

/** Published projects of one owner (RLS already limits this to published ones for others). */
export async function listPublishedByOwner(ownerId: string, limit = 12): Promise<ProjectRow[]> {
  if (!uuidSchema.safeParse(ownerId).success) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .select(COLUMNS)
    .eq("owner_id", ownerId)
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(limit);
  if (error) return [];
  return (data ?? []) as ProjectRow[];
}

export type ProjectWithOwner = ProjectRow & { owner: { display_name: string } | null };

/** One project by id. RLS decides whether the caller can see it. */
export async function getProject(id: string): Promise<ProjectWithOwner | null> {
  if (!uuidSchema.safeParse(id).success) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("projects")
    .select(`${COLUMNS}, owner:profiles!owner_id(display_name)`)
    .eq("id", id)
    .maybeSingle();
  return (data as unknown as ProjectWithOwner | null) ?? null;
}

export type OwnProjectSummary = ProjectRow & { proposals: { count: number }[] };

export async function listOwnProjects(ownerId: string): Promise<OwnProjectSummary[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("projects")
    .select(`${COLUMNS}, proposals(count)`)
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false });
  return (data ?? []) as unknown as OwnProjectSummary[];
}

export type ReviewRow = { decision: "approved" | "rejected"; note: string | null; created_at: string };
export type ProposalWithDeveloper = {
  id: string;
  message: string;
  status: ProposalStatus;
  created_at: string;
  developer: { id: string; display_name: string; bio: string | null } | null;
  team: { name: string } | null;
};

export async function getOwnProjectDetail(id: string, ownerId: string) {
  if (!uuidSchema.safeParse(id).success) return null;
  const supabase = await createClient();
  const { data: project } = await supabase
    .from("projects")
    .select(COLUMNS)
    .eq("id", id)
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (!project) return null;

  const [reviews, proposals] = await Promise.all([
    supabase
      .from("project_reviews")
      .select("decision, note, created_at")
      .eq("project_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("proposals")
      .select("id, message, status, created_at, developer:profiles!developer_id(id, display_name, bio), team:teams!team_id(name)")
      .eq("project_id", id)
      .order("created_at", { ascending: false }),
  ]);

  return {
    project: project as ProjectRow,
    reviews: (reviews.data ?? []) as ReviewRow[],
    proposals: (proposals.data ?? []) as unknown as ProposalWithDeveloper[],
  };
}

export type MyProposal = {
  id: string;
  message: string;
  status: ProposalStatus;
  created_at: string;
  project: {
    id: string;
    title: string;
    status: ProjectStatus;
    remuneration_min_cents: number;
    remuneration_max_cents: number;
  } | null;
  team: { name: string } | null;
};

export async function listMyProposals(developerId: string): Promise<MyProposal[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("proposals")
    .select(
      "id, message, status, created_at, project:projects!project_id(id, title, status, remuneration_min_cents, remuneration_max_cents), team:teams!team_id(name)",
    )
    .eq("developer_id", developerId)
    .order("created_at", { ascending: false });
  return (data ?? []) as unknown as MyProposal[];
}

/** The developer's most recent proposal to a project, if any. */
export async function getMyProposalFor(projectId: string, developerId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("proposals")
    .select("id, message, status, created_at")
    .eq("project_id", projectId)
    .eq("developer_id", developerId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as { id: string; message: string; status: ProposalStatus; created_at: string } | null) ?? null;
}

/** Projects waiting for review. Only moderators with a 2FA session can read them (RLS). */
export async function listReviewQueue(): Promise<ProjectWithOwner[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("projects")
    .select(`${COLUMNS}, owner:profiles!owner_id(display_name)`)
    .eq("status", "in_review")
    .order("submitted_at", { ascending: true });
  return (data ?? []) as unknown as ProjectWithOwner[];
}
