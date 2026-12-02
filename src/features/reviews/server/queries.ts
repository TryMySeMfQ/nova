import "server-only";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/features/projects/schemas";

export type ReviewRow = {
  id: string;
  contract_id: string;
  reviewer_id: string;
  reviewee_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  reviewer: { display_name: string } | null;
};

const COLUMNS =
  "id, contract_id, reviewer_id, reviewee_id, rating, comment, created_at, reviewer:profiles!reviewer_id(display_name)";

/**
 * Reviews of one contract that the caller can see: the ones they wrote, and the ones they
 * received once published (RLS decides; a review is private until the other side reviews
 * or the window ends).
 */
export async function listContractReviews(contractId: string): Promise<ReviewRow[]> {
  if (!uuidSchema.safeParse(contractId).success) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("reviews")
    .select(COLUMNS)
    .eq("contract_id", contractId)
    .is("hidden_at", null)
    .order("created_at", { ascending: true });
  return (data ?? []) as unknown as ReviewRow[];
}

export type PublicReview = { id: string; rating: number; comment: string | null; created_at: string };

/** Published reviews about a public developer profile. */
export async function listDeveloperReviews(developerId: string, limit = 10): Promise<PublicReview[]> {
  if (!uuidSchema.safeParse(developerId).success) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("reviews")
    .select("id, rating, comment, created_at")
    .eq("reviewee_id", developerId)
    .is("hidden_at", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as PublicReview[];
}

export type DeveloperRating = { average: number | null; total: number };

export async function getDeveloperRating(developerId: string): Promise<DeveloperRating> {
  if (!uuidSchema.safeParse(developerId).success) return { average: null, total: 0 };
  const supabase = await createClient();
  const { data } = await supabase.rpc("developer_rating", { p_developer: developerId });
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || !row.total) return { average: null, total: 0 };
  return { average: Number(row.average), total: Number(row.total) };
}
