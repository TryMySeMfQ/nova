import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ConfirmActionForm } from "@/components/form/confirm-action-form";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { Avatar } from "@/components/layout/avatar";
import { PageShell } from "@/components/layout/page-shell";
import { Badge } from "@/components/ui/badge";
import { requireDeveloper } from "@/features/identity/server/viewer";
import { acceptInvitationAction, createTeamAction, declineInvitationAction } from "@/features/teams/actions";
import { CreateTeamForm } from "@/features/teams/components/team-forms";
import { listMyInvitations, listMyTeams } from "@/features/teams/server/queries";

export const metadata: Metadata = { title: "Equipes", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" });

export default function TeamsPage() {
  return (
    <PageShell title="Equipes" description="Reúna outros desenvolvedores para propor a projetos de equipe." width="wide">
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <Teams />
      </Suspense>
    </PageShell>
  );
}

async function Teams() {
  const viewer = await requireDeveloper("/equipes");
  const [teams, invitations] = await Promise.all([listMyTeams(), listMyInvitations(viewer.id)]);

  return (
    <div className="grid gap-10">
      {invitations.length > 0 ? (
        <section className="grid gap-4" aria-labelledby="convites">
          <h2 id="convites" className="flex items-center gap-2 text-xl font-semibold">
            Convites recebidos
            <Badge>{invitations.length}</Badge>
          </h2>
          <ul className="grid gap-4">
            {invitations.map((invitation) => (
              <li key={invitation.id} className="grid gap-4 panel border-primary/40 p-5">
                <div className="flex items-center gap-4">
                  <Avatar name={invitation.team?.name ?? "Equipe"} className="size-12 text-lg" />
                  <div className="grid gap-0.5">
                    <p>
                      <strong>{invitation.inviter?.display_name ?? "Alguém"}</strong> convidou você para a equipe{" "}
                      <strong>{invitation.team?.name ?? "—"}</strong>.
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Válido até {dateFormat.format(new Date(invitation.expires_at))}.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3">
                  <ConfirmActionForm
                    action={acceptInvitationAction.bind(null, invitation.id)}
                    label="Aceitar"
                    pendingLabel="Entrando…"
                    variant="default"
                  />
                  <ConfirmActionForm
                    action={declineInvitationAction.bind(null, invitation.id)}
                    label="Recusar"
                    pendingLabel="Recusando…"
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="grid gap-4" aria-labelledby="minhas-equipes">
        <h2 id="minhas-equipes" className="text-xl font-semibold">
          Minhas equipes
        </h2>
        {teams.length === 0 ? (
          <div className="grid justify-items-center gap-2 rounded-2xl border border-dashed border-border p-10 text-center">
            <p className="font-heading text-lg font-semibold">Nenhuma equipe por aqui ainda</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Equipes podem propor a projetos e ser contratadas. Crie a primeira abaixo e convide outros desenvolvedores.
            </p>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {teams.map((team) => (
              <li key={team.id}>
                <Link
                  href={`/equipes/${team.id}`}
                  className="group flex items-center gap-4 panel p-5 transition-colors hover:border-primary/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <Avatar name={team.name} className="size-12 text-lg" />
                  <span className="grid min-w-0 flex-1 gap-1">
                    <span className="truncate text-lg font-medium">{team.name}</span>
                    <span>
                      <Badge variant={team.leader_id === viewer.id ? "default" : "secondary"}>
                        {team.leader_id === viewer.id ? "Você lidera" : "Integrante"}
                      </Badge>
                    </span>
                  </span>
                  <span aria-hidden="true" className="text-muted-foreground transition-transform group-hover:translate-x-1">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid max-w-md gap-4 panel p-6" aria-labelledby="nova-equipe">
        <h2 id="nova-equipe" className="text-xl font-semibold">
          Criar uma equipe
        </h2>
        <p className="text-sm text-muted-foreground">
          Quem cria a equipe é a liderança: convida integrantes e envia as propostas em nome da equipe. Uma equipe tem até
          10 pessoas.
        </p>
        <CreateTeamForm action={createTeamAction} />
      </section>
    </div>
  );
}
