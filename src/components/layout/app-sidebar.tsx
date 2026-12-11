import { getViewer, type Viewer } from "@/features/identity/server/viewer";
import { EnvValidationError } from "@/lib/env/schema";
import { getNavItems } from "./nav-config";
import { NavLinks } from "./nav-links";

/** Sidebar for signed-in people on large screens. Renders nothing when signed out. Reads the session: use inside <Suspense>. */
export async function AppSidebar() {
  let viewer: Viewer | null = null;
  try {
    viewer = await getViewer();
  } catch (error) {
    if (!(error instanceof EnvValidationError)) throw error;
  }
  if (!viewer) return null;

  return (
    <aside className="hidden w-56 shrink-0 border-r border-border lg:block">
      <nav aria-label="Seções" className="sticky top-16 p-4">
        <NavLinks items={getNavItems(viewer.role, viewer.staffRole)} />
      </nav>
    </aside>
  );
}
