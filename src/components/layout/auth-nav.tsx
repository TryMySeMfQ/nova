import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AccountMenu } from "./account-menu";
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

  return (
    <>
      {/* The public list is where developers find work; clients manage their own projects instead. */}
      <Button asChild variant="ghost" size="sm">
        <Link href="/desenvolvedores">Desenvolvedores</Link>
      </Button>
      {viewer.role === "developer" ? (
        <>
          <Button asChild variant="ghost" size="sm">
            <Link href="/projetos">Projetos</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href="/minhas-propostas">Minhas propostas</Link>
          </Button>
        </>
      ) : (
        <Button asChild variant="ghost" size="sm">
          <Link href="/meus-projetos">Meus projetos</Link>
        </Button>
      )}
      {viewer.role === "developer" ? (
        <>
          <Button asChild variant="ghost" size="sm">
            <Link href="/equipes">Equipes</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href="/progresso">Progresso</Link>
          </Button>
        </>
      ) : null}
      <Button asChild variant="ghost" size="sm">
        <Link href="/contratacoes">Contratações</Link>
      </Button>
      <Button asChild variant="ghost" size="sm">
        <Link href="/conversas">Conversas</Link>
      </Button>
      {viewer.staffRole ? (
        <Button asChild variant="ghost" size="sm">
          <Link href="/moderacao">Moderação</Link>
        </Button>
      ) : null}
      <AccountMenu name={viewer.displayName} color={viewer.avatarColor} frame={viewer.avatarFrame} email={viewer.email} signOut={signOutAction} />
    </>
  );
}
