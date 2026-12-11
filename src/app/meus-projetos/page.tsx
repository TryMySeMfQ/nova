import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { requireClient } from "@/features/identity/server/viewer";
import { ProjectStatusBadge } from "@/features/projects/components/status-badge";
import { formatRange } from "@/features/projects/money";
import { listOwnProjects } from "@/features/projects/server/queries";

export const metadata: Metadata = { title: "Meus projetos", robots: { index: false } };

export default function MyProjectsPage() {
  return (
    <PageShell title="Meus projetos" description="Publique projetos remunerados e acompanhe as propostas." width="wide">
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <MyProjects />
      </Suspense>
    </PageShell>
  );
}

async function MyProjects() {
  const viewer = await requireClient("/meus-projetos");
  const projects = await listOwnProjects(viewer.id);

  return (
    <div className="grid gap-6">
      <Button asChild className="justify-self-start">
        <Link href="/meus-projetos/novo">Novo projeto</Link>
      </Button>

      {projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <p className="font-medium">Você ainda não criou projetos</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Descreva o que precisa e a faixa de remuneração. A moderação revisa antes de o projeto ficar público.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border border-y border-border">
          {projects.map((project) => {
            const count = project.proposals?.[0]?.count ?? 0;
            return (
              <li key={project.id} className="grid gap-3 py-5 md:grid-cols-[1fr_13rem_5rem_6rem] md:items-center md:gap-6">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-lg font-semibold">
                    <Link href={`/meus-projetos/${project.id}`} className="underline-offset-4 hover:underline">
                      {project.title}
                    </Link>
                  </h2>
                  <ProjectStatusBadge status={project.status} />
                </div>
                <p className="figures md:text-right">{formatRange(project.remuneration_min_cents, project.remuneration_max_cents)}</p>
                <p className="figures text-muted-foreground md:text-right">
                  {project.slots} {project.slots === 1 ? "vaga" : "vagas"}
                </p>
                <p className="figures text-muted-foreground md:text-right">
                  {count} {count === 1 ? "proposta" : "propostas"}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
