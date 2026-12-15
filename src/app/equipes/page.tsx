import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Calendar, FolderOpen, KanbanSquare, MessageSquare } from "lucide-react";
import { ConfirmActionForm } from "@/components/form/confirm-action-form";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { Avatar } from "@/components/layout/avatar";
import { PageShell } from "@/components/layout/page-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AVAILABILITY_LABELS } from "@/features/identity/constants";
import { requireDeveloper } from "@/features/identity/server/viewer";
import {
  acceptInvitationAction,
  acceptLeadershipTransferAction,
  createTeamAction,
  declineInvitationAction,
  declineLeadershipTransferAction,
} from "@/features/teams/actions";
import { CreateTeamForm } from "@/features/teams/components/team-forms";
import { listMyActiveTeamProjects, listMyInvitations, listMyLeadershipTransfers, listMyTeams } from "@/features/teams/server/queries";

const WORKSPACE_SHORTCUTS = [
  { icon: KanbanSquare, label: "Quadro de tarefas" },
  { icon: MessageSquare, label: "Chat da equipe" },
  { icon: FolderOpen, label: "Arquivos" },
  { icon: Calendar, label: "Calendário" },
] as const;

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
  const [teams, invitations, transfers] = await Promise.all([
    listMyTeams(),
    listMyInvitations(viewer.id),
    listMyLeadershipTransfers(viewer.id),
  ]);
  const activeProjects = await listMyActiveTeamProjects(teams.map((team) => team.id));
  const teamNameOf = new Map(teams.map((team) => [team.id, team.name]));
  const totalMembers = teams.reduce((sum, team) => sum + team.member_count, 0);
  const totalActiveProjects = teams.reduce((sum, team) => sum + team.active_projects, 0);

  return (
    <div className="grid gap-10">
      {teams.length > 0 || invitations.length > 0 ? (
        <dl className="grid grid-cols-3 divide-x divide-border panel text-center">
          <div className="grid gap-1 p-4">
            <dd className="font-heading text-3xl font-semibold">{totalMembers}</dd>
            <dt className="text-sm text-muted-foreground">{totalMembers === 1 ? "integrante" : "integrantes"}</dt>
          </div>
          <div className="grid gap-1 p-4">
            <dd className="font-heading text-3xl font-semibold">{totalActiveProjects}</dd>
            <dt className="text-sm text-muted-foreground">{totalActiveProjects === 1 ? "projeto ativo" : "projetos ativos"}</dt>
          </div>
          <div className="grid gap-1 p-4">
            <dd className="font-heading text-3xl font-semibold">{invitations.length}</dd>
            <dt className="text-sm text-muted-foreground">{invitations.length === 1 ? "convite pendente" : "convites pendentes"}</dt>
          </div>
        </dl>
      ) : null}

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

      {transfers.length > 0 ? (
        <section className="grid gap-4" aria-labelledby="pedidos-lideranca">
          <h2 id="pedidos-lideranca" className="flex items-center gap-2 text-xl font-semibold">
            Pedidos de liderança
            <Badge>{transfers.length}</Badge>
          </h2>
          <ul className="grid gap-4">
            {transfers.map((transfer) => (
              <li key={transfer.id} className="grid gap-4 panel border-primary/40 p-5">
                <div className="flex items-center gap-4">
                  <Avatar name={transfer.team?.name ?? "Equipe"} className="size-12 text-lg" />
                  <div className="grid gap-0.5">
                    <p>
                      <strong>{transfer.from?.display_name ?? "A liderança"}</strong> quer passar a liderança da equipe{" "}
                      <strong>{transfer.team?.name ?? "—"}</strong> para você.
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Válido até {dateFormat.format(new Date(transfer.expires_at))}. Ao aceitar, você envia as propostas da
                      equipe e confirma ou cancela as contratações.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3">
                  <ConfirmActionForm
                    action={acceptLeadershipTransferAction.bind(null, transfer.id)}
                    label="Aceitar liderança"
                    pendingLabel="Aceitando…"
                    variant="default"
                    confirmMessage="Assumir a liderança desta equipe?"
                  />
                  <ConfirmActionForm
                    action={declineLeadershipTransferAction.bind(null, transfer.id)}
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="minhas-equipes" className="text-xl font-semibold">
            Minhas equipes
          </h2>
          <Button asChild variant="outline">
            <Link href="/equipes/explorar">Explorar equipes</Link>
          </Button>
        </div>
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
                    <span className="flex flex-wrap items-center gap-2">
                      <Badge variant={team.leader_id === viewer.id ? "default" : "secondary"}>
                        {team.leader_id === viewer.id ? "Você lidera" : "Integrante"}
                      </Badge>
                      {team.availability ? <Badge variant="outline">{AVAILABILITY_LABELS[team.availability]}</Badge> : null}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {team.member_count} {team.member_count === 1 ? "integrante" : "integrantes"} ·{" "}
                      {team.active_projects} {team.active_projects === 1 ? "projeto ativo" : "projetos ativos"}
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

      {teams.length > 0 ? (
        <section className="grid gap-4" aria-labelledby="projetos-equipe">
          <h2 id="projetos-equipe" className="text-xl font-semibold">
            Projetos ativos da equipe
          </h2>
          {activeProjects.length === 0 ? (
            <p className="panel p-5 text-sm text-muted-foreground">Nenhum projeto ativo agora.</p>
          ) : (
            <ul className="grid gap-3">
              {activeProjects.map((project) => (
                <li key={project.contractId}>
                  <Link
                    href={`/projetos/${project.projectId}`}
                    className="flex flex-wrap items-center justify-between gap-3 panel p-4 transition-colors hover:border-primary/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <span className="grid gap-0.5">
                      <span className="font-medium">{project.projectTitle}</span>
                      <span className="text-sm text-muted-foreground">{teamNameOf.get(project.teamId) ?? "Equipe"}</span>
                    </span>
                    <Badge variant="secondary">Em andamento</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {teams.length > 0 ? (
        <section className="grid gap-4" aria-labelledby="workspace">
          <h2 id="workspace" className="text-xl font-semibold">
            Espaço de trabalho da equipe
          </h2>
          <div className="grid gap-4 panel p-5">
            <p className="text-sm text-muted-foreground">
              Quadro de tarefas, chat da equipe, arquivos e calendário ainda dependem de definição de produto (armazenamento e
              acompanhamento por IA). Por enquanto, use as conversas por proposta e os comentários do projeto.
            </p>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {WORKSPACE_SHORTCUTS.map(({ icon: Icon, label }) => (
                <li
                  key={label}
                  className="grid gap-2 justify-items-center rounded-lg border border-dashed border-border p-4 text-center text-muted-foreground"
                >
                  <Icon aria-hidden="true" className="size-5" />
                  <span className="text-sm">{label}</span>
                  <Badge variant="outline">Em breve</Badge>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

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
