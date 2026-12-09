import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ProfileForm } from "@/features/identity/components/profile-form";
import { ROLE_LABELS } from "@/features/identity/constants";
import { getOwnProfile } from "@/features/identity/server/queries";
import { requireUser } from "@/features/identity/server/session";
import { SkillPicker } from "@/features/skills/components/skill-picker";
import { listProfileSkills, listSkillCatalog } from "@/features/skills/server/queries";

export const metadata: Metadata = {
  title: "Meu perfil",
  robots: { index: false },
};

export default function ProfilePage() {
  return (
    <PageShell title="Meu perfil" width="wide">
      <Suspense fallback={<FormSkeleton fields={2} />}>
        <ProfileContent />
      </Suspense>
    </PageShell>
  );
}

async function SkillsSection({ profileId }: { profileId: string }) {
  const [catalog, mine] = await Promise.all([listSkillCatalog(), listProfileSkills(profileId)]);

  // Never offer the editor when the current tags could not be read: saving from an empty
  // selection would erase them.
  if (!catalog || catalog.length === 0 || !mine) {
    return (
      <Alert variant="destructive" role="alert">
        <AlertDescription>
          Não foi possível carregar suas habilidades agora. Tente novamente em instantes.
        </AlertDescription>
      </Alert>
    );
  }

  return <SkillPicker catalog={catalog} initialIds={mine.map((skill) => skill.id)} />;
}

async function ProfileContent() {
  // Redirects to /entrar when signed out. RLS protects the data as well.
  const user = await requireUser("/perfil");
  const profile = await getOwnProfile(user.id);

  if (!profile) {
    console.error("[perfil] profile row not found for authenticated user");
    return (
      <Alert variant="destructive" role="alert">
        <AlertDescription>
          Não foi possível carregar seu perfil. Tente novamente em instantes.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="grid gap-8">
      <dl className="grid gap-4 rounded-xl border border-border p-5 sm:grid-cols-2">
        <div className="grid gap-1">
          <dt className="text-sm text-muted-foreground">E-mail</dt>
          <dd className="break-all">{user.email ?? "Não informado"}</dd>
        </div>
        <div className="grid gap-1">
          <dt className="text-sm text-muted-foreground">Tipo de conta</dt>
          <dd>{ROLE_LABELS[profile.role]}</dd>
        </div>
      </dl>

      <ProfileForm
        role={profile.role}
        initial={{
          displayName: profile.display_name,
          bio: profile.bio ?? "",
          isPublic: profile.is_public,
        }}
      />

      {profile.role === "developer" ? (
        <div className="border-t border-border pt-8">
          <Suspense fallback={<FormSkeleton fields={3} />}>
            <SkillsSection profileId={profile.id} />
          </Suspense>
        </div>
      ) : null}

      {profile.role === "developer" && profile.is_public ? (
        <p className="text-sm text-muted-foreground">
          Seu perfil público:{" "}
          <Link
            href={`/desenvolvedores/${profile.id}`}
            className="text-primary-text underline underline-offset-4"
          >
            ver como visitante
          </Link>
        </p>
      ) : null}
    </div>
  );
}
