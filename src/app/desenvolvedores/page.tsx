import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireViewer } from "@/features/identity/server/viewer";
import { inviteToProjectAction } from "@/features/marketplace/actions";
import { InviteToProjectForm } from "@/features/marketplace/components/invite-to-project-form";
import { listPublishedByOwner } from "@/features/projects/server/queries";
import { FavoriteButton } from "@/features/marketplace/components/favorite-button";
import { ProfileFilterFields } from "@/features/marketplace/components/profile-filter-fields";
import { hasProfileFilters, listingHref, parseProfileFilters } from "@/features/marketplace/filters";
import { favoriteKeys, searchDevelopersFiltered } from "@/features/marketplace/server/queries";
import { DeveloperCard } from "@/features/skills/components/developer-card";
import { DeveloperFilter } from "@/features/skills/components/developer-filter";
import {
  DEVELOPERS_PAGE_SIZE,
  MAX_FILTER_TAGS,
  parsePage,
  parseTagFilter,
} from "@/features/skills/filter";
import { listSkillCatalog } from "@/features/skills/server/queries";

// Not indexed, like the other profile pages (Q6).
export const metadata: Metadata = { title: "Desenvolvedores", robots: { index: false } };

type SearchParams = PageProps<"/desenvolvedores">["searchParams"];

export default function DevelopersPage({ searchParams }: PageProps<"/desenvolvedores">) {
  return (
    <PageShell
      title="Desenvolvedores"
      description="Encontre pessoas pelas tecnologias com que trabalham. As habilidades são informadas por elas e não são verificadas pela Nova."
      width="full"
    >
      <Suspense fallback={<ListSkeleton />}>
        <DeveloperList searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

function ListSkeleton() {
  return (
    <div role="status" aria-busy="true" className="grid gap-4 sm:grid-cols-2">
      <span className="sr-only">Carregando desenvolvedores…</span>
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-40 w-full" />
      ))}
    </div>
  );
}

const joinNames = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`;

async function DeveloperList({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const page = parsePage(params.page);

  // The directory is for signed-in users only (D-78). After signing in, the person comes back
  // to the same search.
  const asked = (Array.isArray(params.tag) ? params.tag : params.tag ? [params.tag] : []).slice(0, 20);
  const viewer = await requireViewer(listingHref("/desenvolvedores", asked, parseProfileFilters(params), page));

  const catalog = await listSkillCatalog();
  if (!catalog || catalog.length === 0) {
    return (
      <Alert variant="destructive" role="alert">
        <AlertDescription>Não foi possível carregar a lista agora. Tente novamente em instantes.</AlertDescription>
      </Alert>
    );
  }

  const { slugs, unknown, truncated } = parseTagFilter(params.tag, catalog);
  const filters = parseProfileFilters(params);
  const result = await searchDevelopersFiltered({ slugs, filters, page });
  const isClient = viewer.role === "client";
  const favorites = isClient ? await favoriteKeys() : new Set<string>();
  const ownProjects = isClient ? await listPublishedByOwner(viewer.id, 50) : [];
  const extra = <ProfileFilterFields filters={filters} />;
  if (!result) {
    return (
      <div className="grid gap-6">
        <DeveloperFilter catalog={catalog} selected={slugs} collapsible extra={extra} filtered={hasProfileFilters(filters)} />
        <Alert variant="destructive" role="alert">
          <AlertDescription>Não foi possível buscar desenvolvedores agora. Tente novamente em instantes.</AlertDescription>
        </Alert>
      </div>
    );
  }

  const { items, total } = result;
  // A page past the end (for example, an old link) goes back to the first one.
  if (items.length === 0 && page > 1) redirect(listingHref("/desenvolvedores", slugs, filters, 1));

  const pages = Math.max(1, Math.ceil(total / DEVELOPERS_PAGE_SIZE));
  const names = slugs.map((slug) => catalog.find((skill) => skill.slug === slug)?.name ?? slug);
  const filtered = slugs.length > 0 || hasProfileFilters(filters);

  return (
    <div className="grid gap-6">
      <DeveloperFilter catalog={catalog} selected={slugs} collapsible extra={extra} filtered={hasProfileFilters(filters)} />

      {unknown > 0 ? (
        <p role="status" className="text-sm text-muted-foreground">
          {unknown === 1 ? "Uma habilidade do link não existe" : `${unknown} habilidades do link não existem`} e{" "}
          {unknown === 1 ? "foi ignorada" : "foram ignoradas"}.
        </p>
      ) : null}
      {truncated ? (
        <p role="status" className="text-sm text-muted-foreground">
          Usamos só as {MAX_FILTER_TAGS} primeiras habilidades escolhidas.
        </p>
      ) : null}

      <p role="status" className="text-sm text-muted-foreground">
        {total === 0
          ? "Nenhum desenvolvedor encontrado."
          : `${total} ${total === 1 ? "desenvolvedor encontrado" : "desenvolvedores encontrados"}${names.length > 0 ? ` com ${joinNames(names)}` : ""}.`}
      </p>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <p className="font-medium">{filtered ? "Ninguém corresponde a esses filtros" : "Ainda não há perfis públicos por aqui"}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {filtered
              ? "Tente escolher menos filtros ou limpe todos."
              : "Quando desenvolvedores ativarem o perfil público, eles aparecem nesta lista."}
          </p>
          {filtered ? (
            <Button asChild variant="outline" className="mt-4">
              <Link href="/desenvolvedores">Limpar filtros</Link>
            </Button>
          ) : null}
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {items.map((developer) => (
            <li key={developer.id} className="relative">
              <DeveloperCard
                developer={developer}
                footer={isClient ? (
                  <div className="grid gap-2">
                    <FavoriteButton kind="developer" id={developer.id} name={developer.display_name} favorite={favorites.has(`developer:${developer.id}`)} />
                    <InviteToProjectForm
                      action={inviteToProjectAction.bind(null, "developer", developer.id)}
                      projects={ownProjects}
                      targetName={developer.display_name}
                      idPrefix={`invite-${developer.id}`}
                    />
                  </div>
                ) : undefined}
              />
            </li>
          ))}
        </ul>
      )}

      {pages > 1 ? (
        <nav aria-label="Paginação" className="flex items-center justify-between gap-4">
          {page > 1 ? (
            <Button asChild variant="outline">
              <Link href={listingHref("/desenvolvedores", slugs, filters, page - 1)} rel="prev">
                Anterior
              </Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">
            Página {page} de {pages}
          </span>
          {page < pages ? (
            <Button asChild variant="outline">
              <Link href={listingHref("/desenvolvedores", slugs, filters, page + 1)} rel="next">
                Próxima
              </Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
