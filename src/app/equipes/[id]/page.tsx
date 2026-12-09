import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ConfirmActionForm } from "@/components/form/confirm-action-form";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { requireDeveloper } from "@/features/identity/server/viewer";
import { cancelInvitationAction, inviteToTeamAction, removeMemberAction } from "@/features/teams/actions";
import { TeamCandidates } from "@/features/teams/components/team-candidates";
import { InviteForm } from "@/features/teams/components/team-forms";
import { getTeam } from "@/features/teams/server/queries";

export const metadata: Metadata = { title: "Equipe", robots: { index: false } };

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
  const viewer = await requireDeveloper(`/equipes/${id}`);
  const detail = await getTeam(id);
  if (!detail) notFound();
  const { team, members, invitations } = detail;
  const isLeader = team.leader_id === viewer.id;

  return (
    <div className="grid gap-8">
      <h2 className="text-2xl font-semibold">{team.name}</h2>

      <section className="grid gap-4" aria-labelledby="integrantes">
        <h3 id="integrantes" className="text-xl font-semibold">
          Integrantes ({members.length} de 10)
        </h3>
        <ul className="grid gap-3">
          {members.map((member) => (
            <li key={member.developer_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4">
              <span>
                <Link href={`/desenvolvedores/${member.developer_id}`} className="font-medium underline-offset-4 hover:underline">
                  {member.profile?.display_name ?? "Integrante"}
                </Link>
                {member.developer_id === team.leader_id ? <span className="ml-2 text-sm text-muted-foreground">Liderança</span> : null}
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
            <div className="max-w-md">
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
                  <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4">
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

      <p className="text-sm text-muted-foreground">
        A liderança envia as propostas em nome da equipe e confirma a conclusão ou cancela contratações. Todos os integrantes
        da equipe no momento da aceitação aparecem na contratação.
      </p>
    </div>
  );
}
