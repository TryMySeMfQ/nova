import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { requireDeveloper } from "@/features/identity/server/viewer";
import { BadgeCatalog } from "@/features/gamification/components/badge-catalog";
import { ChallengesList } from "@/features/gamification/components/challenges-list";
import { MissionsList } from "@/features/gamification/components/missions-list";
import { ProgressSummary } from "@/features/gamification/components/progress-summary";
import { nextFrameFor } from "@/features/gamification/avatar-options";
import { getAvatarUnlocks, getMyProgress, listBadgeCatalog, listMyBadges, listMyChallenges } from "@/features/gamification/server/queries";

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

  const [catalog, mine, challenges, unlocks] = await Promise.all([
    listBadgeCatalog(),
    listMyBadges(viewer.id),
    listMyChallenges(),
    getAvatarUnlocks(),
  ]);
  const nextFrame = nextFrameFor(unlocks.frames);

  return (
    <div className="grid gap-8">
      <ProgressSummary progress={progress} />
      <p className="panel p-4 text-sm text-muted-foreground">
        {nextFrame ? (
          <>
            Próxima recompensa: a moldura <strong className="text-foreground">{nextFrame.label}</strong> para o seu avatar, no nível {nextFrame.level}.{" "}
          </>
        ) : (
          "Você desbloqueou todas as molduras. "
        )}
        <Link href="/perfil" className="text-primary-text underline underline-offset-4">
          Personalizar avatar
        </Link>
      </p>
      <MissionsList earnedBadges={new Set(mine.map((badge) => badge.badge_code))} />
      <ChallengesList challenges={challenges} />
      <BadgeCatalog catalog={catalog} mine={mine} />
    </div>
  );
}
