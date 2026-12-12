import "server-only";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/features/projects/schemas";
import type { MeasureType } from "../schemas";

export type MeasureRow = {
  id: string;
  target_user_id: string;
  staff_id: string;
  measure_type: MeasureType;
  justification: string;
  evidence: string | null;
  report_id: string | null;
  expires_at: string | null;
  appeal_text: string | null;
  appealed_at: string | null;
  created_at: string;
  target: { display_name: string } | null;
  staff: { display_name: string } | null;
};

const COLUMNS =
  "id, target_user_id, staff_id, measure_type, justification, evidence, report_id, expires_at, appeal_text, appealed_at, created_at, " +
  "target:profiles!target_user_id(display_name), staff:profiles!staff_id(display_name)";

/** The signed-in person's own measures (RLS), newest first, so they can see and contest them. */
export async function listMyMeasures(): Promise<MeasureRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("staff_measures").select(COLUMNS).order("created_at", { ascending: false });
  return (data ?? []) as unknown as MeasureRow[];
}

/** A user's measure history, for staff reviewing a report about their profile. RLS: staff with 2FA only. */
export async function listMeasuresForUser(targetUserId: string): Promise<MeasureRow[]> {
  if (!uuidSchema.safeParse(targetUserId).success) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("staff_measures")
    .select(COLUMNS)
    .eq("target_user_id", targetUserId)
    .order("created_at", { ascending: false });
  return (data ?? []) as unknown as MeasureRow[];
}

/** Every measure ever applied, for the staff history page. RLS: staff with 2FA only. */
export async function listAllMeasures(limit = 100): Promise<MeasureRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("staff_measures").select(COLUMNS).order("created_at", { ascending: false }).limit(limit);
  return (data ?? []) as unknown as MeasureRow[];
}
