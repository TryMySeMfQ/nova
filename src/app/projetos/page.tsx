import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageShell } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ProjectCard } from "@/features/projects/components/project-card";
import { parseBrlToCents } from "@/features/projects/money";
import { listPublishedProjects, PAGE_SIZE } from "@/features/projects/server/queries";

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
  const page = Math.max(1, Math.floor(Number(first(params.page))) || 1);

  const { items, total } = await listPublishedProjects({ q, minCents, page });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const linkFor = (target: number) => {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (minText) search.set("min", minText);
    if (target > 1) search.set("page", String(target));
    const query = search.toString();
    return `/projetos${query ? `?${query}` : ""}`;
  };

  return (
    <div className="grid gap-6">
      <form method="get" role="search" aria-label="Filtrar projetos" className="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <div className="grid gap-2">
          <Label htmlFor="q">Buscar</Label>
          <Input id="q" name="q" type="search" defaultValue={q} placeholder="Ex.: aplicativo, site, loja" maxLength={100} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="min">Paga pelo menos (R$)</Label>
          <Input id="min" name="min" inputMode="decimal" defaultValue={minText} placeholder="1000" />
        </div>
        <Button type="submit">Filtrar</Button>
      </form>

      {minText && minCents === undefined ? (
        <p role="status" className="text-sm text-destructive">
          O valor informado não é válido, então o filtro de remuneração foi ignorado.
        </p>
      ) : null}

      <p role="status" className="text-sm text-muted-foreground">
        {total === 0 ? "Nenhum projeto encontrado." : `${total} ${total === 1 ? "projeto encontrado" : "projetos encontrados"}.`}
      </p>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <p className="font-medium">Ainda não há projetos por aqui</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {q || minText ? "Tente outra busca ou limpe os filtros." : "Quando um contratante publicar e a moderação aprovar, o projeto aparece nesta lista."}
          </p>
          {q || minText ? (
            <Button asChild variant="outline" className="mt-4">
              <Link href="/projetos">Limpar filtros</Link>
            </Button>
          ) : null}
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {items.map((project) => (
            <li key={project.id} className="relative">
              <ProjectCard project={project} />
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
