import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ConfirmActionForm } from "@/components/form/confirm-action-form";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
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
          <h2 id="convites" className="text-xl font-semibold">
            Convites recebidos
          </h2>
          <ul className="grid gap-4">
            {invitations.map((invitation) => (
              <li key={invitation.id} className="grid gap-3 rounded-xl border border-border p-5">
                <p>
                  <strong>{invitation.inviter?.display_name ?? "Alguém"}</strong> convidou você para a equipe{" "}
                  <strong>{invitation.team?.name ?? "—"}</strong>.
                </p>
                <p className="text-sm text-muted-foreground">
                  Válido até {dateFormat.format(new Date(invitation.expires_at))}.
                </p>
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
          <div className="rounded-xl border border-dashed border-border p-6 text-center text-muted-foreground">
            Você ainda não participa de nenhuma equipe. Crie a primeira abaixo.
          </div>
        ) : (
          <ul className="grid gap-3">
            {teams.map((team) => (
              <li key={team.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-5">
                <Link href={`/equipes/${team.id}`} className="text-lg font-medium underline-offset-4 hover:underline">
                  {team.name}
                </Link>
                <span className="text-sm text-muted-foreground">{team.leader_id === viewer.id ? "Você lidera" : "Integrante"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid max-w-md gap-4" aria-labelledby="nova-equipe">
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
