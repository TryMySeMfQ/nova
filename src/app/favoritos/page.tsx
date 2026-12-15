import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AVAILABILITY_LABELS } from "@/features/identity/constants";
import { requireViewer } from "@/features/identity/server/viewer";
import { FavoriteButton } from "@/features/marketplace/components/favorite-button";
import { listMyFavorites } from "@/features/marketplace/server/queries";

export const metadata: Metadata = { title: "Favoritos", robots: { index: false } };

const KIND_LABEL: Record<"developer" | "team" | "project", string> = {
  developer: "Programador(a)",
  team: "Equipe",
  project: "Projeto",
};

const hrefFor = (kind: "developer" | "team" | "project", id: string) =>
  kind === "team" ? `/equipes/${id}` : kind === "project" ? `/projetos/${id}` : `/desenvolvedores/${id}`;

export default function FavoritesPage() {
  return (
    <PageShell title="Favoritos" description="Programadores, equipes e projetos que você marcou. Só aparecem os que continuam públicos ou publicados." width="wide">
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <Favorites />
      </Suspense>
    </PageShell>
  );
}

async function Favorites() {
  await requireViewer("/favoritos");
  const favorites = await listMyFavorites();
  if (!favorites) {
    return (
      <Alert variant="destructive" role="alert">
        <AlertDescription>Não foi possível carregar os favoritos agora. Tente novamente em instantes.</AlertDescription>
      </Alert>
    );
  }
  if (favorites.length === 0) {
    return (
      <div className="grid justify-items-center gap-2 rounded-2xl border border-dashed border-border p-10 text-center">
        <p className="font-heading text-lg font-semibold">Nenhum favorito ainda</p>
        <p className="text-sm text-muted-foreground">Use o botão Favoritar nas listas de programadores, de equipes e de projetos.</p>
        <div className="flex gap-4 text-sm">
          <Link href="/desenvolvedores" className="text-primary-text underline underline-offset-4">Ver programadores</Link>
          <Link href="/equipes/explorar" className="text-primary-text underline underline-offset-4">Explorar equipes</Link>
          <Link href="/projetos" className="text-primary-text underline underline-offset-4">Ver projetos</Link>
        </div>
      </div>
    );
  }
  return (
    <ul className="grid gap-3">
      {favorites.map((item) => (
        <li key={`${item.kind}:${item.id}`} className="flex flex-wrap items-center justify-between gap-4 panel p-4">
          <div className="grid gap-0.5">
            <Link href={hrefFor(item.kind, item.id)} className="font-medium underline-offset-4 hover:underline">
              {item.name}
            </Link>
            <p className="text-sm text-muted-foreground">
              {KIND_LABEL[item.kind]}
              {item.availability ? ` · ${AVAILABILITY_LABELS[item.availability]}` : ""}
            </p>
            {item.summary ? <p className="text-sm text-muted-foreground">{item.summary}</p> : null}
          </div>
          <FavoriteButton kind={item.kind} id={item.id} name={item.name} favorite />
        </li>
      ))}
    </ul>
  );
}
