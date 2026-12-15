import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ContractStatusBadge } from "@/features/contracts/components/contract-status-badge";
import { listMyContracts } from "@/features/contracts/server/queries";
import { ProgressSummary } from "@/features/gamification/components/progress-summary";
import { getMyProgress } from "@/features/gamification/server/queries";
import { requireDeveloper } from "@/features/identity/server/viewer";
import { listMyProjectInvitations } from "@/features/marketplace/server/queries";
import { ProposalStatusBadge } from "@/features/projects/components/status-badge";
import { listMyProposals } from "@/features/projects/server/queries";
import { listMyInvitations } from "@/features/teams/server/queries";

export const metadata: Metadata = { title: "Painel", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
/** How many recent items a summary list shows before pointing to the full page. */
const RECENT = 5;

export default function DashboardPage() {
  return (
    <PageShell title="Painel" description="O que está acontecendo com você na Nova agora." width="wide">
      <Suspense fallback={<FormSkeleton fields={4} />}>
        <Dashboard />
      </Suspense>
    </PageShell>
  );
}

async function Dashboard() {
  const viewer = await requireDeveloper("/painel");
  const [proposals, projectInvitations, teamInvitations, contracts, progress] = await Promise.all([
    listMyProposals(viewer.id),
    listMyProjectInvitations(),
    listMyInvitations(viewer.id),
    listMyContracts(),
    getMyProgress(),
  ]);

  const pendingProposals = proposals.filter((p) => p.status === "pending" || p.status === "shortlisted");
  // Same count shown on the sidebar badges for /convites and /equipes.
  const pendingInvitations = (projectInvitations ?? []).filter((i) => i.status === "pending").length + teamInvitations.length;
  const activeContracts = contracts.filter((c) => c.status === "active");

  return (
    <div className="grid gap-10">
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link href="/projetos">Explorar projetos</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/equipes">Minhas equipes</Link>
        </Button>
      </div>

      <dl className="grid grid-cols-3 divide-x divide-border panel text-center">
        <div className="grid gap-1 p-4">
          <dd className="font-heading text-3xl font-semibold">{pendingProposals.length}</dd>
          <dt className="text-sm text-muted-foreground">{pendingProposals.length === 1 ? "proposta em análise" : "propostas em análise"}</dt>
        </div>
        <div className="grid gap-1 p-4">
          <dd className="font-heading text-3xl font-semibold">{pendingInvitations}</dd>
          <dt className="text-sm text-muted-foreground">{pendingInvitations === 1 ? "convite pendente" : "convites pendentes"}</dt>
        </div>
        <div className="grid gap-1 p-4">
          <dd className="font-heading text-3xl font-semibold">{activeContracts.length}</dd>
          <dt className="text-sm text-muted-foreground">{activeContracts.length === 1 ? "contratação ativa" : "contratações ativas"}</dt>
        </div>
      </dl>

      {progress ? (
        <ProgressSummary progress={progress} />
      ) : (
        <Alert variant="destructive" role="alert">
          <AlertDescription>Não foi possível carregar seu progresso agora. Tente novamente em instantes.</AlertDescription>
        </Alert>
      )}

      <section className="grid gap-4" aria-labelledby="propostas-recentes">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="propostas-recentes" className="text-xl font-semibold">
            Propostas recentes
          </h2>
          <Link href="/minhas-propostas" className="text-sm text-primary-text underline underline-offset-4">
            Ver todas
          </Link>
        </div>
        {proposals.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-6 text-center">
            <p className="text-sm text-muted-foreground">Você ainda não enviou propostas.</p>
          </div>
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {proposals.slice(0, RECENT).map((proposal) => (
              <li key={proposal.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <span className="min-w-0 truncate">
                  {proposal.project ? (
                    <Link href={`/projetos/${proposal.project.id}`} className="underline-offset-4 hover:underline">
                      {proposal.project.title}
                    </Link>
                  ) : (
                    "Projeto indisponível"
                  )}
                  <span className="ml-2 text-sm text-muted-foreground">{dateFormat.format(new Date(proposal.created_at))}</span>
                </span>
                <ProposalStatusBadge status={proposal.status} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-4" aria-labelledby="contratacoes-ativas">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="contratacoes-ativas" className="text-xl font-semibold">
            Contratações ativas
          </h2>
          <Link href="/contratacoes" className="text-sm text-primary-text underline underline-offset-4">
            Ver todas
          </Link>
        </div>
        {activeContracts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-6 text-center">
            <p className="text-sm text-muted-foreground">Nenhuma contratação ativa no momento.</p>
          </div>
        ) : (
          <ul className="grid gap-3">
            {activeContracts.slice(0, RECENT).map((contract) => (
              <li key={contract.id}>
                <Link
                  href={`/contratacoes/${contract.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 panel p-4 transition-colors hover:border-primary/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="min-w-0 truncate">{contract.terms_snapshot.project_title}</span>
                  <ContractStatusBadge status={contract.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
