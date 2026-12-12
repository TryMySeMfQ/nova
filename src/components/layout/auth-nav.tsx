import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AccountMenu } from "./account-menu";
import { MobileNav } from "./mobile-nav";
import { getNavBadges } from "./nav-badges";
import { getNavItems } from "./nav-config";
import { signOutAction } from "@/features/identity/actions";
import { getViewer, type Viewer } from "@/features/identity/server/viewer";
import { EnvValidationError } from "@/lib/env/schema";

/** Reads the session at request time, so it must render inside <Suspense>. */
export async function AuthNav() {
  let viewer: Viewer | null = null;
  try {
    viewer = await getViewer();
  } catch (error) {
    // Only "Supabase is not configured" is handled here (for example in CI).
    // Anything else, including Next.js' internal signal that cookies() is a
    // request-time read, MUST propagate.
    if (!(error instanceof EnvValidationError)) throw error;
    console.warn("[auth-nav] Supabase is not configured; showing the signed-out state.");
  }

  if (!viewer) {
    return (
      <>
        <Button asChild variant="ghost" size="sm">
          <Link href="/projetos">Projetos</Link>
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link href="/entrar">Entrar</Link>
        </Button>
        <Button asChild size="sm">
          <Link href="/cadastro">Criar conta</Link>
        </Button>
      </>
    );
  }

  const badges = await getNavBadges(viewer);
  return (
    <>
      <MobileNav items={getNavItems(viewer.role, viewer.staffRole)} badges={badges} />
      <AccountMenu name={viewer.displayName} color={viewer.avatarColor} frame={viewer.avatarFrame} email={viewer.email} signOut={signOutAction} />
    </>
  );
}
