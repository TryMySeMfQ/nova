import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { StaffRole } from "@/features/identity/server/viewer";

export type StaffEntry = {
  user_id: string;
  role: StaffRole;
  display_name: string | null;
  email: string | null;
  created_at: string;
};

/** Administrators with a 2FA session only (enforced by the database function). */
export async function listStaff(): Promise<StaffEntry[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("list_staff");
  return (data ?? []) as StaffEntry[];
}
