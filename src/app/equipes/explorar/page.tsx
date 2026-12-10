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
import { TeamCard } from "@/features/marketplace/components/team-card";
import { hasProfileFilters, listingHref, parseProfileFilters } from "@/features/marketplace/filters";
import { favoriteKeys, searchTeams } from "@/features/marketplace/server/queries";
import { DeveloperFilter } from "@/features/skills/components/developer-filter";
import { DEVELOPERS_PAGE_SIZE, parsePage, parseTagFilter } from "@/features/skills/filter";
import { listSkillCatalog } from "@/features/skills/server/queries";

const PATH = "/equipes/explorar";
export const metadata: Metadata = { title: "Explorar equipes", robots: { index: false } };

export default function ExploreTeamsPage({ searchParams }: PageProps<"/equipes/explorar">) {
  return (
    <PageShell
      breadcrumbs={[{ label: "Equipes" }, { label: "Explorar" }]}
      title="Explorar equipes"
      description="Equipes que publicaram o perfil. As informações são declaradas pelas equipes e não são verificadas pela Nova."
      width="full"
    >
      <Suspense
        fallback={
          <div role="status" aria-busy="true" className="grid gap-4 sm:grid-cols-2">
            <span className="sr-only">Carregando equipes…</span>
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-40 w-full" />
            ))}
          </div>
        }
      >
        <TeamList searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function TeamList({ searchParams }: { searchParams: PageProps<"/equipes/explorar">["searchParams"] }) {
  const params = await searchParams;
  const page = parsePage(params.page);
  const filters = parseProfileFilters(params);
  const asked = (Array.isArray(params.tag) ? params.tag : params.tag ? [params.tag] : []).slice(0, 20);
  const viewer = await requireViewer(listingHref(PATH, asked, filters, page));

  const catalog = await listSkillCatalog();
  if (!catalog || catalog.length === 0) {
    return (
      <Alert variant="destructive" role="alert">
        <AlertDescription>Não foi possível carregar a lista agora. Tente novamente em instantes.</AlertDescription>
      </Alert>
    );
  }
  const { slugs } = parseTagFilter(params.tag, catalog);
  const filter = (
    <DeveloperFilter
      catalog={catalog}
      selected={slugs}
      action={PATH}
      collapsible
      subject="as equipes"
      ariaLabel="Filtrar equipes por tecnologia"
      extra={<ProfileFilterFields filters={filters} withExperience={false} />}
      filtered={hasProfileFilters(filters)}
    />
  );

  const result = await searchTeams({ slugs, filters, page });
  if (!result) {
    return (
      <div className="grid gap-6">
        {filter}
        <Alert variant="destructive" role="alert">
          <AlertDescription>Não foi possível buscar equipes agora. Tente novamente em instantes.</AlertDescription>
        </Alert>
      </div>
    );
  }
  const { items, total } = result;
  if (items.length === 0 && page > 1) redirect(listingHref(PATH, slugs, filters, 1));

  const isClient = viewer.role === "client";
  const favorites = isClient ? await favoriteKeys() : new Set<string>();
  const ownProjects = isClient ? await listPublishedByOwner(viewer.id, 50) : [];
  const pages = Math.max(1, Math.ceil(total / DEVELOPERS_PAGE_SIZE));
  const filtered = slugs.length > 0 || hasProfileFilters(filters);

  return (
    <div className="grid gap-6">
      {filter}
      <p role="status" className="text-sm text-muted-foreground">
        {total === 0 ? "Nenhuma equipe encontrada." : `${total} ${total === 1 ? "equipe encontrada" : "equipes encontradas"}.`}
      </p>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <p className="font-medium">{filtered ? "Nenhuma equipe corresponde a esses filtros" : "Ainda não há equipes públicas"}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {filtered ? "Tente escolher menos filtros ou limpe todos." : "Quando uma equipe publicar o perfil, ela aparece nesta lista."}
          </p>
          {filtered ? (
            <Button asChild variant="outline" className="mt-4">
              <Link href={PATH}>Limpar filtros</Link>
            </Button>
          ) : null}
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {items.map((team) => (
            <li key={team.id} className="relative">
              <TeamCard
                team={team}
                footer={isClient ? (
                  <div className="grid gap-2">
                    <FavoriteButton kind="team" id={team.id} name={team.name} favorite={favorites.has(`team:${team.id}`)} />
                    <InviteToProjectForm
                      action={inviteToProjectAction.bind(null, "team", team.id)}
                      projects={ownProjects}
                      targetName={team.name}
                      idPrefix={`invite-${team.id}`}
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
              <Link href={listingHref(PATH, slugs, filters, page - 1)} rel="prev">Anterior</Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">Página {page} de {pages}</span>
          {page < pages ? (
            <Button asChild variant="outline">
              <Link href={listingHref(PATH, slugs, filters, page + 1)} rel="next">Próxima</Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
