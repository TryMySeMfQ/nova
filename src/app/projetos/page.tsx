import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getViewer } from "@/features/identity/server/viewer";
import { FavoriteButton } from "@/features/marketplace/components/favorite-button";
import { favoriteKeys } from "@/features/marketplace/server/queries";
import { ProjectCard } from "@/features/projects/components/project-card";
import { ProjectFilterFields } from "@/features/projects/components/project-filter-fields";
import { hasProjectFilters, parseProjectFilters, projectsHref } from "@/features/projects/filters";
import { parseBrlToCents } from "@/features/projects/money";
import { listPublishedProjects, PAGE_SIZE } from "@/features/projects/server/queries";
import { DeveloperFilter } from "@/features/skills/components/developer-filter";
import { MAX_FILTER_TAGS, parsePage, parseTagFilter } from "@/features/skills/filter";
import { listSkillCatalog } from "@/features/skills/server/queries";

export const metadata: Metadata = { title: "Projetos" };

type SearchParams = PageProps<"/projetos">["searchParams"];

export default function ProjectsPage({ searchParams }: PageProps<"/projetos">) {
  return (
    <PageShell
      title="Projetos"
      description="Projetos remunerados publicados por contratantes, já revisados pela moderação."
      width="full"
    >
      <Suspense fallback={<ListSkeleton />}>
        <ProjectList searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

function ListSkeleton() {
  return (
    <div role="status" aria-busy="true" className="grid gap-4 sm:grid-cols-2">
      <span className="sr-only">Carregando projetos…</span>
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-44 w-full" />
      ))}
    </div>
  );
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function ProjectList({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const q = first(params.q)?.trim().slice(0, 100) || undefined;
  const minText = first(params.min)?.trim() || undefined;
  const minCents = minText ? (parseBrlToCents(minText) ?? undefined) : undefined;
  const page = parsePage(params.page);
  const filters = parseProjectFilters(params);

  const viewer = await getViewer();
  const isDeveloper = viewer?.role === "developer";
  // The checkbox only ever renders for a developer, so a stray value from an old link is ignored.
  const favoritesOnly = filters.favoritesOnly && isDeveloper;

  const catalog = await listSkillCatalog();
  if (!catalog || catalog.length === 0) {
    return (
      <Alert variant="destructive" role="alert">
        <AlertDescription>Não foi possível carregar a lista agora. Tente novamente em instantes.</AlertDescription>
      </Alert>
    );
  }
  const { slugs, unknown, truncated } = parseTagFilter(params.tag, catalog);

  const filterForm = (
    <DeveloperFilter
      catalog={catalog}
      selected={slugs}
      action="/projetos"
      subject="os projetos"
      ariaLabel="Filtrar projetos por tecnologia"
      collapsible
      extra={<ProjectFilterFields filters={filters} q={q} minText={minText} showFavorites={isDeveloper} />}
      filtered={Boolean(q) || Boolean(minText) || hasProjectFilters(filters)}
    />
  );

  const result = await listPublishedProjects({
    q,
    minCents,
    page,
    skillSlugs: slugs,
    difficulty: filters.difficulty,
    deadlineBefore: filters.deadlineBefore,
    favoritesOnly,
  });
  if (!result) {
    return (
      <div className="grid gap-6">
        {filterForm}
        <Alert variant="destructive" role="alert">
          <AlertDescription>Não foi possível buscar projetos agora. Tente novamente em instantes.</AlertDescription>
        </Alert>
      </div>
    );
  }

  const { items, total } = result;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const linkFor = (target: number) => projectsHref(slugs, filters, { q, minText }, target);
  if (items.length === 0 && page > 1) redirect(linkFor(1));

  const favorites = isDeveloper ? await favoriteKeys() : new Set<string>();
  const filtered = Boolean(q) || Boolean(minText) || slugs.length > 0 || hasProjectFilters(filters);

  return (
    <div className="grid gap-6">
      {filterForm}

      {minText && minCents === undefined ? (
        <p role="status" className="text-sm text-destructive">
          O valor informado não é válido, então o filtro de remuneração foi ignorado.
        </p>
      ) : null}
      {unknown > 0 ? (
        <p role="status" className="text-sm text-muted-foreground">
          {unknown === 1 ? "Uma tecnologia do link não existe" : `${unknown} tecnologias do link não existem`} e{" "}
          {unknown === 1 ? "foi ignorada" : "foram ignoradas"}.
        </p>
      ) : null}
      {truncated ? (
        <p role="status" className="text-sm text-muted-foreground">
          Usamos só as {MAX_FILTER_TAGS} primeiras tecnologias escolhidas.
        </p>
      ) : null}

      <p role="status" className="text-sm text-muted-foreground">
        {total === 0 ? "Nenhum projeto encontrado." : `${total} ${total === 1 ? "projeto encontrado" : "projetos encontrados"}.`}
      </p>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <p className="font-medium">{filtered ? "Nenhum projeto corresponde a esses filtros" : "Ainda não há projetos por aqui"}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {filtered ? "Tente escolher menos filtros ou limpe todos." : "Quando um contratante publicar e a moderação aprovar, o projeto aparece nesta lista."}
          </p>
          {filtered ? (
            <Button asChild variant="outline" className="mt-4">
              <Link href="/projetos">Limpar filtros</Link>
            </Button>
          ) : null}
        </div>
      ) : (
        <ul className="divide-y divide-border border-y border-border">
          {items.map((project) => (
            <li key={project.id}>
              <ProjectCard
                project={project}
                skills={project.skills}
                footer={
                  isDeveloper ? (
                    <FavoriteButton kind="project" id={project.id} name={project.title} favorite={favorites.has(`project:${project.id}`)} />
                  ) : undefined
                }
              />
            </li>
          ))}
        </ul>
      )}

      {pages > 1 ? (
        <nav aria-label="Paginação" className="flex items-center justify-between gap-4">
          {page > 1 ? (
            <Button asChild variant="outline">
              <Link href={linkFor(page - 1)} rel="prev">Anterior</Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">
            Página {page} de {pages}
          </span>
          {page < pages ? (
            <Button asChild variant="outline">
              <Link href={linkFor(page + 1)} rel="next">Próxima</Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
