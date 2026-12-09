import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageShell } from "@/components/layout/page-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { profileIdSchema } from "@/features/identity/schemas";
import { getVisibleProfile } from "@/features/identity/server/queries";
import { getViewer } from "@/features/identity/server/viewer";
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
  const [profile, viewer] = await Promise.all([getVisibleProfile(id), getViewer()]);
  if (!profile || profile.role !== "developer") notFound();
  const [rating, reviews, badges, skills] = await Promise.all([
    getDeveloperRating(profile.id),
    listDeveloperReviews(profile.id),
    listPublicBadges(profile.id),
    listProfileSkills(profile.id),
  ]);

  const since = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(
    new Date(profile.created_at),
  );

  return (
    <PageShell title={profile.display_name} description={`Desenvolvedor(a) na Nova desde ${since}`} width="wide">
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
      <SkillTags skills={skills ?? []} />
      <PublicBadges badges={badges} />
      <DeveloperReviews rating={rating} reviews={reviews} />
      {viewer && viewer.id !== profile.id ? (
        <ReportButton action={createReportAction.bind(null, "profile", profile.id)} label="Denunciar este perfil" />
      ) : null}
    </PageShell>
  );
}
