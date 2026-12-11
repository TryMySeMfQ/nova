import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/layout/avatar";
import { PageShell } from "@/components/layout/page-shell";
import { ExternalLink } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { profileIdSchema } from "@/features/identity/schemas";
import { ProfessionalSummary } from "@/features/identity/components/professional-summary";
import { getProfessionalProfile, getVisibleProfile, listCompletedProjects } from "@/features/identity/server/queries";
import { getViewer } from "@/features/identity/server/viewer";
import { getPublicImageUrls, imageKey } from "@/features/images/server/queries";
import { PublicBadges } from "@/features/gamification/components/public-badges";
import { listPublicBadges } from "@/features/gamification/server/queries";
import { createReportAction } from "@/features/reports/actions";
import { ReportButton } from "@/features/reports/components/report-forms";
import { DeveloperReviews } from "@/features/reviews/components/developer-reviews";
import { getDeveloperRating, listDeveloperReviews } from "@/features/reviews/server/queries";
import { SkillTags } from "@/features/skills/components/skill-tags";
import { listProfileSkills } from "@/features/skills/server/queries";

// Not indexed while the public-profile policy is provisional (Q6).
export const metadata: Metadata = {
  title: "Perfil de desenvolvedor",
  robots: { index: false },
};

export default function DeveloperProfilePage({ params }: PageProps<"/desenvolvedores/[id]">) {
  return (
    <Suspense
      fallback={
        <PageShell title="Perfil de desenvolvedor" width="wide">
          <div role="status" aria-busy="true" className="grid gap-3">
            <span className="sr-only">Carregando…</span>
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-20 w-full" />
          </div>
        </PageShell>
      }
    >
      <DeveloperProfile params={params} />
    </Suspense>
  );
}

async function DeveloperProfile({
  params,
}: {
  params: PageProps<"/desenvolvedores/[id]">["params"];
}) {
  const { id } = await params;
  // A malformed id can never be a profile: answer "not found" before touching the session
  // or the database.
  if (!profileIdSchema.safeParse(id).success) notFound();
  // RLS decides visibility: visitors only receive public developer profiles.
  const profile = await getVisibleProfile(id);
  if (!profile || profile.role !== "developer") notFound();
  const viewer = await getViewer();
  const [rating, reviews, badges, projects, skills, professional, images] = await Promise.all([
    getDeveloperRating(profile.id),
    listDeveloperReviews(profile.id),
    listPublicBadges(profile.id),
    listCompletedProjects(profile.id),
    listProfileSkills(profile.id),
    getProfessionalProfile(profile.id),
    getPublicImageUrls({ profiles: [profile.id] }),
  ]);

  const since = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(
    new Date(profile.created_at),
  );

  const month = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });

  return (
    <PageShell
      title={profile.display_name}
      description={`Desenvolvedor(a) na Nova desde ${since}`}
      width="wide"
      leading={<Avatar name={profile.display_name} color={profile.avatar_color} frame={profile.avatar_frame} imageUrl={images.get(imageKey({ profileId: profile.id }, "photo"))} className="size-24 text-4xl" />}
    >
      <dl className="grid grid-cols-3 divide-x divide-border panel text-center">
        <div className="grid gap-1 p-4">
          <dd className="font-heading text-3xl font-semibold">{projects.length}</dd>
          <dt className="text-sm text-muted-foreground">{projects.length === 1 ? "projeto concluído" : "projetos concluídos"}</dt>
        </div>
        <div className="grid gap-1 p-4">
          <dd className="font-heading text-3xl font-semibold">
            {rating.average === null ? "—" : new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(rating.average)}
          </dd>
          <dt className="text-sm text-muted-foreground">{rating.total === 0 ? "sem avaliações ainda" : "nota média"}</dt>
        </div>
        <div className="grid gap-1 p-4">
          <dd className="font-heading text-3xl font-semibold">{badges.length}</dd>
          <dt className="text-sm text-muted-foreground">{badges.length === 1 ? "medalha" : "medalhas"}</dt>
        </div>
      </dl>
      {profile.github_url ? (
        <a
          href={profile.github_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex w-fit items-center gap-2 rounded-lg border border-input px-3 py-2 text-sm outline-none transition-colors hover:border-primary hover:text-primary-text focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          GitHub: {profile.github_url.replace("https://github.com/", "")}
          <ExternalLink aria-hidden="true" className="size-4" />
          <span className="sr-only">(abre em nova aba)</span>
        </a>
      ) : null}
      <section aria-labelledby="sobre" className="grid gap-2">
        <h2 id="sobre" className="text-lg font-medium">
          Sobre
        </h2>
        {profile.bio ? (
          <p className="whitespace-pre-line">{profile.bio}</p>
        ) : (
          <p className="text-muted-foreground">Este perfil ainda não tem uma bio.</p>
        )}
      </section>
      <ProfessionalSummary profile={professional} />
      <SkillTags skills={skills ?? []} />
      <PublicBadges badges={badges} />
      <section aria-labelledby="projetos" className="grid gap-3">
        <h2 id="projetos" className="text-lg font-medium">
          Projetos concluídos na Nova
        </h2>
        {projects.length === 0 ? (
          <p className="text-muted-foreground">Ainda não há projetos concluídos na Nova.</p>
        ) : (
          <ul className="grid gap-px overflow-hidden panel bg-border">
            {projects.map((project) => (
              <li key={project.project_id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 bg-background px-4 py-3">
                <span className="font-medium">{project.title}</span>
                <span className="text-sm text-muted-foreground">
                  Concluído em {month.format(new Date(project.completed_at))}
                  {project.rating ? (
                    <span className="ml-3 text-success" role="img" aria-label={`Nota ${project.rating} de 5`}>
                      {"★".repeat(project.rating)}
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <DeveloperReviews rating={rating} reviews={reviews} />
      {viewer && viewer.id !== profile.id ? (
        <ReportButton action={createReportAction.bind(null, "profile", profile.id)} label="Denunciar este perfil" />
      ) : null}
    </PageShell>
  );
}
