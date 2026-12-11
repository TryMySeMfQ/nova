import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ConfirmActionForm } from "@/components/form/confirm-action-form";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { startConversationAction } from "@/features/chat/actions";
import { conversationIdsByProposal } from "@/features/chat/server/queries";
import { contractIdsByProposal } from "@/features/contracts/server/queries";
import { requireDeveloper } from "@/features/identity/server/viewer";
import { withdrawProposalAction } from "@/features/projects/actions";
import { ProposalStatusBadge } from "@/features/projects/components/status-badge";
import { formatRange } from "@/features/projects/money";
import { listMyProposals } from "@/features/projects/server/queries";
import { REVIEWABLE_PROPOSAL } from "@/features/projects/status";

export const metadata: Metadata = { title: "Minhas propostas", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" });

export default function MyProposalsPage() {
  return (
    <PageShell title="Minhas propostas" description="Acompanhe as propostas que você enviou." width="wide">
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <MyProposals />
      </Suspense>
    </PageShell>
  );
}

async function MyProposals() {
  const viewer = await requireDeveloper("/minhas-propostas");
  const proposals = await listMyProposals(viewer.id);
  const conversationIds = await conversationIdsByProposal(proposals.map((p) => p.id));
  const contractIds = await contractIdsByProposal(proposals.filter((p) => p.status === "accepted").map((p) => p.id));

  if (proposals.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border p-8 text-center">
        <p className="font-medium">Você ainda não enviou propostas</p>
        <p className="mt-1 text-sm text-muted-foreground">Explore os projetos publicados e envie sua primeira proposta.</p>
        <Button asChild className="mt-4">
          <Link href="/projetos">Ver projetos</Link>
        </Button>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border border-y border-border">
      {proposals.map((proposal) => (
        <li key={proposal.id} className="grid gap-3 py-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">
              {proposal.project ? (
                <Link href={`/projetos/${proposal.project.id}`} className="underline-offset-4 hover:underline">
                  {proposal.project.title}
                </Link>
              ) : (
                "Projeto indisponível"
              )}
            </h2>
            <ProposalStatusBadge status={proposal.status} />
          </div>
          <p className="text-sm text-muted-foreground">
            {proposal.team ? `Em nome da equipe ${proposal.team.name} · ` : null}Enviada em {dateFormat.format(new Date(proposal.created_at))}
            {proposal.project ? ` · ${formatRange(proposal.project.remuneration_min_cents, proposal.project.remuneration_max_cents)}` : null}
          </p>
          <p className="whitespace-pre-line">{proposal.message}</p>
          {proposal.status === "accepted" && contractIds.get(proposal.id) ? (
            <Button asChild size="sm" className="justify-self-start">
              <Link href={`/contratacoes/${contractIds.get(proposal.id)}`}>Ver contratação</Link>
            </Button>
          ) : null}
          {proposal.status !== "withdrawn" && proposal.status !== "rejected" ? (
            conversationIds.get(proposal.id) ? (
              <Button asChild variant="outline" size="sm" className="justify-self-start">
                <Link href={`/conversas/${conversationIds.get(proposal.id)}`}>Abrir conversa</Link>
              </Button>
            ) : (
              <form action={startConversationAction.bind(null, proposal.id)}>
                <Button type="submit" variant="outline" size="sm">
                  Conversar com o contratante
                </Button>
              </form>
            )
          ) : null}
          {REVIEWABLE_PROPOSAL.includes(proposal.status) ? (
            <div className="max-w-xs">
              <ConfirmActionForm
                action={withdrawProposalAction.bind(null, proposal.id)}
                label="Retirar proposta"
                pendingLabel="Retirando…"
                confirmMessage="Retirar esta proposta? Você poderá enviar uma nova depois."
              />
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
