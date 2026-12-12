import "server-only";
import { listMyProjectInvitations } from "@/features/marketplace/server/queries";
import { listMyInvitations } from "@/features/teams/server/queries";
import type { Viewer } from "@/features/identity/server/viewer";

export type NavBadges = Record<string, number>;

/** Pending-invite counts shown next to a nav item. Developer-only for now; empty for other roles. */
export async function getNavBadges(viewer: Viewer): Promise<NavBadges> {
  if (viewer.role !== "developer") return {};

  const [projectInvitations, teamInvitations] = await Promise.all([
    listMyProjectInvitations(),
    listMyInvitations(viewer.id),
  ]);
  const badges: NavBadges = {};
  const pendingProjects = (projectInvitations ?? []).filter((invitation) => invitation.status === "pending").length;
  if (pendingProjects > 0) badges["/convites"] = pendingProjects;
  if (teamInvitations.length > 0) badges["/equipes"] = teamInvitations.length;
  return badges;
}
