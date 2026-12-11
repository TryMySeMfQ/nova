import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/layout/avatar";
import { PageShell } from "@/components/layout/page-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { createReportAction } from "@/features/reports/actions";
import { ReportButton } from "@/features/reports/components/report-forms";
import { CompanySummary } from "@/features/identity/components/company-summary";
import { profileIdSchema } from "@/features/identity/schemas";
import {
  getCompanyContact,
  getCompanyProfile,
  getCompanyStats,
  getVisibleProfile,
} from "@/features/identity/server/queries";
import { getViewer } from "@/features/identity/server/viewer";
import { getPublicImageUrls, imageKey } from "@/features/images/server/queries";
import { ProjectCard } from "@/features/projects/components/project-card";
import { listPublishedByOwner } from "@/features/projects/server/queries";

export const metadata: Metadata = { title: "Empresa", robots: { index: false } };

export default function CompanyPage({ params }: PageProps<"/empresas/[id]">) {
  return (
    <Suspense
      fallback={
        <PageShell title="Empresa" width="wide">
          <div role="status" aria-busy="true" className="grid gap-3">
            <span className="sr-only">Carregando…</span>
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-20 w-full" />
          </div>
        </PageShell>
      }
    >
      <Company params={params} />
    </Suspense>
  );
}

async function Company({ params }: { params: PageProps<"/empresas/[id]">["params"] }) {
  const { id } = await params;
  // A malformed id can never be a profile: answer "not found" before touching the session or the database.
  if (!profileIdSchema.safeParse(id).success) notFound();
  // RLS decides visibility: others only receive companies that chose to be public.
  const profile = await getVisibleProfile(id);
  if (!profile || profile.role !== "client") notFound();
  const viewer = await getViewer();
  const [company, contact, stats, projects, images] = await Promise.all([
    getCompanyProfile(id),
    getCompanyContact(id),
    getCompanyStats(id),
    listPublishedByOwner(id),
    getPublicImageUrls({ profiles: [id] }),
  ]);
  const logo = images.get(imageKey({ profileId: id }, "logo"));
  const cover = images.get(imageKey({ profileId: id }, "cover"));

  return (
    <PageShell
      title={profile.display_name}
      description="Empresa na Nova"
      width="wide"
      leading={logo ? <Avatar name={profile.display_name} imageUrl={logo} className="size-20 text-3xl" /> : undefined}
    >
      {cover ? (
        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL.
        <img src={cover} alt={`Capa de ${profile.display_name}`} className="h-40 w-full rounded-2xl object-cover sm:h-56" />
      ) : null}
      <CompanySummary profile={company} contact={contact} stats={stats} />
      <section aria-labelledby="sobre" className="grid gap-2">
        <h2 id="sobre" className="text-lg font-medium">
          Sobre
        </h2>
        {profile.bio ? (
          <p className="whitespace-pre-line">{profile.bio}</p>
        ) : (
          <p className="text-muted-foreground">Esta empresa ainda não escreveu uma descrição.</p>
        )}
      </section>
      <section aria-labelledby="projetos" className="grid gap-3">
        <h2 id="projetos" className="text-lg font-medium">
          Projetos publicados
        </h2>
        {projects.length === 0 ? (
          <p className="text-muted-foreground">Nenhum projeto publicado no momento.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {projects.map((project) => (
              <li key={project.id} className="relative">
                <ProjectCard project={project} />
              </li>
            ))}
          </ul>
        )}
      </section>
      {viewer && viewer.id !== profile.id ? (
        <ReportButton action={createReportAction.bind(null, "profile", profile.id)} label="Denunciar este perfil" />
      ) : null}
    </PageShell>
  );
}
