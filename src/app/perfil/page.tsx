import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { Avatar } from "@/components/layout/avatar";
import { PageShell } from "@/components/layout/page-shell";
import { AvatarPicker } from "@/features/gamification/components/avatar-picker";
import { getAvatarUnlocks } from "@/features/gamification/server/queries";
import { ProgressBar } from "@/features/gamification/components/progress-bar";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ProfileForm } from "@/features/identity/components/profile-form";
import { ROLE_LABELS } from "@/features/identity/constants";
import { getCompanyContact, getCompanyProfile, getOwnProfile, getProfessionalProfile } from "@/features/identity/server/queries";
import { requireUser } from "@/features/identity/server/session";
import { ImageUploadField } from "@/features/images/components/image-upload-field";
import { getOwnImages } from "@/features/images/server/queries";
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

async function ImagesSection({ role }: { role: "developer" | "client" }) {
  const images = await getOwnImages();
  if (!images) {
    return (
      <Alert variant="destructive" role="alert">
        <AlertDescription>Não foi possível carregar suas imagens agora. Tente novamente em instantes.</AlertDescription>
      </Alert>
    );
  }
  const of = (purpose: "photo" | "logo" | "cover") => images.find((image) => image.purpose === purpose);
  return role === "developer" ? (
    <ImageUploadField purpose="photo" current={of("photo")} hint="Opcional. Só aparece com o perfil público; sem foto vale o avatar." />
  ) : (
    <div className="grid gap-4 md:grid-cols-2">
      <ImageUploadField purpose="logo" current={of("logo")} hint="Mínimo 100 px de cada lado." />
      <ImageUploadField purpose="cover" current={of("cover")} hint="Mínimo 600 px de largura." />
    </div>
  );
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

  const [professional, company, contact] =
    profile.role === "developer"
      ? [await getProfessionalProfile(profile.id), null, null]
      : [null, await getCompanyProfile(profile.id), await getCompanyContact(profile.id)];

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-center gap-4 panel p-5">
        <Avatar name={profile.display_name} color={profile.avatar_color} frame={profile.avatar_frame} className="size-16 text-2xl" />
        <div className="grid min-w-0 gap-0.5">
          <p className="font-heading text-xl font-semibold">{profile.display_name}</p>
          <p className="break-all text-sm text-muted-foreground">{user.email ?? "E-mail não informado"}</p>
        </div>
        <span className="ml-auto rounded-full border border-primary/50 bg-background px-3 py-1 text-sm font-medium text-primary-text">{ROLE_LABELS[profile.role]}</span>
      </div>

      {profile.role === "developer" ? <Completeness profile={profile} /> : null}
      {profile.role === "developer" ? (
        <AvatarPicker
          name={profile.display_name}
          current={{ color: profile.avatar_color, frame: profile.avatar_frame }}
          unlocks={await getAvatarUnlocks()}
        />
      ) : null}

      <Suspense fallback={<FormSkeleton fields={2} />}>
        <ImagesSection role={profile.role} />
      </Suspense>

      <ProfileForm
        role={profile.role}
        initial={{
          displayName: profile.display_name,
          bio: profile.bio ?? "",
          isPublic: profile.is_public,
          githubUrl: profile.github_url ?? "",
          professional: professional ? {
            headline: professional.headline ?? "",
            specialty: professional.specialty ?? "",
            experienceLevel: professional.experience_level ?? "",
            location: professional.location ?? "",
            languages: (professional.languages ?? []).join(", "),
            availability: professional.availability ?? "",
            workMode: professional.work_mode ?? "",
            linkedinUrl: professional.linkedin_url ?? "",
            websiteUrl: professional.website_url ?? "",
          } : undefined,
          // If the company row or the contact could not be read the section is hidden, so saving cannot erase them.
          company: company && contact !== undefined
            ? {
                sector: company.sector ?? "",
                foundedYear: company.founded_year ? String(company.founded_year) : "",
                companySize: company.company_size ?? "",
                location: company.location ?? "",
                websiteUrl: company.website_url ?? "",
                linkedinUrl: company.linkedin_url ?? "",
                contactEmail: contact?.email ?? "",
                contactPhone: contact?.phone ?? "",
                contactPublic: contact?.is_public ?? false,
              }
            : undefined,
        }}
      />

      {profile.role === "developer" ? (
        <div className="border-t border-border pt-8">
          <Suspense fallback={<FormSkeleton fields={3} />}>
            <SkillsSection profileId={profile.id} />
          </Suspense>
        </div>
      ) : null}

      {profile.is_public ? (
        <p className="text-sm text-muted-foreground">
          Seu perfil público:{" "}
          <Link
            href={`${profile.role === "developer" ? "/desenvolvedores" : "/empresas"}/${profile.id}`}
            className="text-primary-text underline underline-offset-4"
          >
            ver como visitante
          </Link>
        </p>
      ) : null}
    </div>
  );
}

type OwnProfile = NonNullable<Awaited<ReturnType<typeof getOwnProfile>>>;

/** What makes a developer profile worth opening: a bio, a GitHub link and being visible. Tells what is missing. */
function Completeness({ profile }: { profile: OwnProfile }) {
  const steps = [
    { done: (profile.bio ?? "").trim().length >= 20, todo: "Escreva uma bio com pelo menos 20 caracteres" },
    { done: Boolean(profile.github_url), todo: "Adicione o link do seu GitHub" },
    { done: profile.is_public, todo: "Deixe o perfil público para os contratantes verem" },
  ];
  const done = steps.filter((step) => step.done).length;
  const missing = steps.filter((step) => !step.done);

  return (
    <section aria-labelledby="completo" className="grid gap-3 panel p-5">
      <h2 id="completo" className="font-heading text-lg font-semibold">
        {missing.length === 0 ? "Seu perfil está completo" : `Seu perfil está ${done} de ${steps.length} completo`}
      </h2>
      <ProgressBar value={done} max={steps.length} label="Perfil completo" />
      {missing.length > 0 ? (
        <ul className="list-disc pl-5 text-sm text-muted-foreground">
          {missing.map((step) => (
            <li key={step.todo}>{step.todo}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
