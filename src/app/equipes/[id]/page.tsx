import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ConfirmActionForm } from "@/components/form/confirm-action-form";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { Avatar } from "@/components/layout/avatar";
import { PageShell } from "@/components/layout/page-shell";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { Badge } from "@/components/ui/badge";
import { getViewer } from "@/features/identity/server/viewer";
import { listSkillCatalog } from "@/features/skills/server/queries";
import { SkillPicker } from "@/features/skills/components/skill-picker";
import {
  cancelInvitationAction,
  inviteToTeamAction,
  removeMemberAction,
  setMyTeamVisibilityAction,
  setTeamSkillsAction,
  updateTeamProfileAction,
} from "@/features/teams/actions";
import { ImageUploadField } from "@/features/images/components/image-upload-field";
import { getOwnImages, getPublicImageUrls, imageKey } from "@/features/images/server/queries";
import { PublicTeamProfile } from "@/features/teams/components/public-team";
import { TeamProfileForm } from "@/features/teams/components/team-profile-form";
import { TeamCandidates } from "@/features/teams/components/team-candidates";
import { InviteForm } from "@/features/teams/components/team-forms";
import { getPublicTeam, getTeam, getTeamProfile, listPublicTeamMembers, listPublicTeamSkills } from "@/features/teams/server/queries";

export const metadata: Metadata = { title: "Equipe", robots: { index: false } };

const MAX_MEMBERS = 10;
const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" });

export default function TeamPage({ params, searchParams }: PageProps<"/equipes/[id]">) {
  return (
    <PageShell title="Equipe" width="wide">
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <Team params={params} searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Team({
  params,
  searchParams,
}: {
  params: PageProps<"/equipes/[id]">["params"];
  searchParams: PageProps<"/equipes/[id]">["searchParams"];
}) {
  const { id } = await params;
  const viewer = await getViewer();
  // Members and the leadership get the management view (RLS only returns teams they belong to).
  // Everyone else, signed in or not, gets the public profile when the team published one.
  const detail = viewer?.role === "developer" ? await getTeam(id) : null;
  if (!viewer || !detail) {
    const publicTeam = await getPublicTeam(id);
    if (!publicTeam) notFound();
    const [skills, members, images] = await Promise.all([listPublicTeamSkills(id), listPublicTeamMembers(id), getPublicImageUrls({ teams: [id] })]);
    return <PublicTeamProfile team={publicTeam} skills={skills} members={members} logoUrl={images.get(imageKey({ teamId: id }, "logo"))} />;
  }
  const { team, members, invitations } = detail;
  const isLeader = team.leader_id === viewer.id;
  const [profile, catalog, ownImages] = await Promise.all([getTeamProfile(id, viewer.id), isLeader ? listSkillCatalog() : null, isLeader ? getOwnImages(id) : null]);

  return (
    <div className="grid gap-8">
      <Breadcrumbs items={[{ label: "Equipes", href: "/equipes" }, { label: "Equipe" }]} />
      <header className="flex flex-wrap items-center gap-5 panel p-6">
        <Avatar name={team.name} className="size-16 text-2xl" />
        <div className="grid min-w-0 flex-1 gap-2">
          <h2 className="truncate text-2xl font-semibold">{team.name}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isLeader ? "default" : "secondary"}>{isLeader ? "Você lidera" : "Integrante"}</Badge>
            <span className="text-sm text-muted-foreground">
              {members.length} de {MAX_MEMBERS} integrantes
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Ocupação da equipe"
            aria-valuemin={0}
            aria-valuemax={MAX_MEMBERS}
            aria-valuenow={members.length}
            className="h-1.5 max-w-xs overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full rounded-full bg-primary" style={{ width: `${(members.length / MAX_MEMBERS) * 100}%` }} />
          </div>
        </div>
        <Link href="/equipes" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          ← Minhas equipes
        </Link>
      </header>

      <section className="grid gap-4" aria-labelledby="integrantes">
        <h3 id="integrantes" className="text-xl font-semibold">
          Integrantes
        </h3>
        <ul className="grid gap-3">
          {members.map((member) => (
            <li key={member.developer_id} className="flex flex-wrap items-center justify-between gap-3 panel p-4">
              <span className="flex items-center gap-3">
                <Avatar name={member.profile?.display_name ?? "Integrante"} className="size-10 text-sm" />
                <span className="grid gap-0.5">
                  <span className="flex items-center gap-2">
                    <Link href={`/desenvolvedores/${member.developer_id}`} className="font-medium underline-offset-4 hover:underline">
                      {member.profile?.display_name ?? "Integrante"}
                    </Link>
                    {member.developer_id === team.leader_id ? <Badge>Liderança</Badge> : null}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Na equipe desde {dateFormat.format(new Date(member.joined_at))}
                  </span>
                </span>
              </span>
              {member.developer_id !== team.leader_id && (isLeader || member.developer_id === viewer.id) ? (
                <ConfirmActionForm
                  action={removeMemberAction.bind(null, team.id, member.developer_id)}
                  label={member.developer_id === viewer.id ? "Sair da equipe" : "Remover"}
                  pendingLabel="Saindo…"
                  confirmMessage={member.developer_id === viewer.id ? "Sair desta equipe?" : "Remover este integrante da equipe?"}
                />
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      {isLeader ? (
        <>
          <section className="grid gap-4" aria-labelledby="convidar">
            <h3 id="convidar" className="text-xl font-semibold">
              Convidar
            </h3>
            <div className="max-w-md panel p-5">
              <InviteForm action={inviteToTeamAction.bind(null, team.id)} />
            </div>
          </section>

          <section id="buscar" className="grid scroll-mt-6 gap-4" aria-labelledby="buscar-titulo">
            <h3 id="buscar-titulo" className="text-xl font-semibold">
              Buscar por habilidade
            </h3>
            <p className="text-sm text-muted-foreground">
              Encontre desenvolvedores com perfil público que trabalham com as tecnologias de que o projeto precisa e
              convide-os. As habilidades são informadas por cada pessoa e não são verificadas pela Nova.
            </p>
            <TeamCandidates
              teamId={team.id}
              searchParams={await searchParams}
              full={members.length + invitations.length >= 10}
            />
          </section>

          {invitations.length > 0 ? (
            <section className="grid gap-4" aria-labelledby="pendentes">
              <h3 id="pendentes" className="text-xl font-semibold">
                Convites pendentes
              </h3>
              <ul className="grid gap-3">
                {invitations.map((invitation) => (
                  <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 panel p-4">
                    <span>
                      {invitation.invitee?.display_name ?? "Pessoa convidada"}
                      <span className="ml-2 text-sm text-muted-foreground">
                        até {dateFormat.format(new Date(invitation.expires_at))}
                      </span>
                    </span>
                    <ConfirmActionForm
                      action={cancelInvitationAction.bind(null, invitation.id)}
                      label="Cancelar convite"
                      pendingLabel="Cancelando…"
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}

      {profile ? (
        <section className="grid gap-3 panel p-4" aria-labelledby="visibilidade">
          <h3 id="visibilidade" className="text-lg font-semibold">
            Seu nome no perfil público
          </h3>
          <p className="text-sm text-muted-foreground">
            {profile.is_public ? "A equipe está pública." : "A equipe ainda é privada."} Seu nome só aparece se você escolher
            e se a equipe estiver pública. Por padrão, ninguém aparece.
          </p>
          <div className="max-w-xs">
            <ConfirmActionForm
              action={setMyTeamVisibilityAction.bind(null, team.id, !profile.show_public)}
              label={profile.show_public ? "Ocultar meu nome" : "Mostrar meu nome"}
              pendingLabel="Salvando…"
              variant={profile.show_public ? "outline" : "default"}
            />
          </div>
          {profile.is_public ? (
            <p className="text-sm text-muted-foreground">
              O endereço desta página também é o endereço público: quem não é da equipe vê o perfil público.
            </p>
          ) : null}
        </section>
      ) : null}

      {isLeader && profile ? (
        <>
          {ownImages ? <ImageUploadField purpose="logo" teamId={team.id} current={ownImages.find((image) => image.purpose === "logo")} hint="Mínimo 100 px de cada lado. Só aparece depois que a equipe publicar o perfil." /> : null}
          <TeamProfileForm
            action={updateTeamProfileAction.bind(null, team.id)}
            initial={{
              description: profile.description ?? "",
              specialties: (profile.specialties ?? []).join(", "),
              availability: profile.availability ?? "",
              workMode: profile.work_mode ?? "",
              location: profile.location ?? "",
              isPublic: profile.is_public,
            }}
          />
          {catalog && catalog.length > 0 ? (
            <SkillPicker
              catalog={catalog}
              initialIds={profile.skills.map((skill) => skill.id)}
              action={setTeamSkillsAction.bind(null, team.id)}
              heading="Tecnologias da equipe"
              hint="Escolha até 15 tecnologias que a equipe domina. São informadas por vocês e a Nova não as verifica. Aparecem no perfil público quando a equipe estiver pública."
              submitLabel="Salvar tecnologias"
            />
          ) : null}
        </>
      ) : null}

      <section className="flex flex-wrap items-center justify-between gap-3 panel p-4" aria-labelledby="financeiro">
        <div className="grid gap-1">
          <h3 id="financeiro" className="flex items-center gap-2 text-lg font-semibold">
            Financeiro <Badge variant="outline">Exemplo</Badge>
          </h3>
          <p className="text-sm text-muted-foreground">
            Veja uma ilustração de como valores e divisão poderão aparecer. Não é real e a Nova não processa pagamentos.
          </p>
        </div>
        <Link href={`/equipes/${team.id}/financeiro`} className="text-sm font-medium underline-offset-4 hover:underline">
          Ver página de exemplo →
        </Link>
      </section>

      <p className="panel p-4 text-sm text-muted-foreground">
        A liderança envia as propostas em nome da equipe e confirma a conclusão ou cancela contratações. Todos os integrantes
        da equipe no momento da aceitação aparecem na contratação.
      </p>
    </div>
  );
}
