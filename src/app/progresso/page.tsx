import type { Metadata } from "next";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { requireDeveloper } from "@/features/identity/server/viewer";
import { BadgeCatalog } from "@/features/gamification/components/badge-catalog";
import { ChallengesList } from "@/features/gamification/components/challenges-list";
import { MissionsList } from "@/features/gamification/components/missions-list";
import { ProgressSummary } from "@/features/gamification/components/progress-summary";
import { getMyProgress, listBadgeCatalog, listMyBadges, listMyChallenges } from "@/features/gamification/server/queries";

export const metadata: Metadata = { title: "Meu progresso", robots: { index: false } };

export default function ProgressPage() {
  return (
    <PageShell
      title="Meu progresso"
      description="Seu caminho na Nova. Só você vê seu XP e nível; no perfil público aparecem apenas as medalhas que você escolher."
      width="wide"
    >
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <Progress />
      </Suspense>
    </PageShell>
  );
}

async function Progress() {
  const viewer = await requireDeveloper("/progresso");
  // First, so the other reads see up-to-date XP and badges.
  const progress = await getMyProgress();

  if (!progress) {
    return (
      <Alert variant="destructive" role="alert">
        <AlertDescription>Não foi possível carregar seu progresso. Tente novamente em instantes.</AlertDescription>
      </Alert>
    );
  }

  const [catalog, mine, challenges] = await Promise.all([listBadgeCatalog(), listMyBadges(viewer.id), listMyChallenges()]);

  return (
    <div className="grid gap-8">
      <ProgressSummary progress={progress} />
      <MissionsList earnedBadges={new Set(mine.map((badge) => badge.badge_code))} />
      <ChallengesList challenges={challenges} />
      <BadgeCatalog catalog={catalog} mine={mine} />
    </div>
  );
}
