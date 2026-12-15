import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ConfirmActionForm } from "@/components/form/confirm-action-form";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { acceptProposalAction, rejectProposalAction, shortlistProposalAction } from "@/features/contracts/actions";
import { startConversationAction } from "@/features/chat/actions";
import { conversationIdsByProposal } from "@/features/chat/server/queries";
import { contractIdsByProposal } from "@/features/contracts/server/queries";
import { createReportAction } from "@/features/reports/actions";
import { ReportButton } from "@/features/reports/components/report-forms";
import { cancelProjectInvitationAction } from "@/features/marketplace/actions";
import { INVITATION_STATUS_LABELS } from "@/features/marketplace/invitations";
import { listProjectInvitations } from "@/features/marketplace/server/queries";
import { requireClient } from "@/features/identity/server/viewer";
import { EXPERIENCE_LABELS } from "@/features/identity/constants";
import { cancelProjectAction, closeProjectAction, submitProjectAction } from "@/features/projects/actions";
import { ProjectStatusBadge, ProposalStatusBadge } from "@/features/projects/components/status-badge";
import { formatRange } from "@/features/projects/money";
import { getOwnProjectDetail } from "@/features/projects/server/queries";
import { EDITABLE, REVIEWABLE_PROPOSAL, SUBMITTABLE } from "@/features/projects/status";

export const metadata: Metadata = { title: "Projeto", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" });

export default function OwnProjectPage({ params }: PageProps<"/meus-projetos/[id]">) {
  return (
    <PageShell breadcrumbs={[{ label: "Meus projetos", href: "/meus-projetos" }, { label: "Meu projeto" }]} title="Meu projeto" width="wide">
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <OwnProject params={params} />
      </Suspense>
    </PageShell>
  );
}

async function OwnProject({ params }: { params: PageProps<"/meus-projetos/[id]">["params"] }) {
  const { id } = await params;
  const viewer = await requireClient(`/meus-projetos/${id}`);
  const detail = await getOwnProjectDetail(id, viewer.id);
  if (!detail) notFound();

  const { project, reviews, proposals } = detail;
  const lastReview = reviews[0];
  const contractIds = await contractIdsByProposal(proposals.filter((p) => p.status === "accepted").map((p) => p.id));
  const conversationIds = await conversationIdsByProposal(proposals.map((p) => p.id));
  const invitations = await listProjectInvitations(id);
  const hiredCount = proposals.filter((p) => p.status === "accepted").length;
  const canReview = project.status === "published";

  return (
    <div className="grid gap-8">
      <section className="grid gap-4" aria-labelledby="resumo">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="resumo" className="text-2xl font-semibold">
            {project.title}
          </h2>
          <ProjectStatusBadge status={project.status} />
        </div>

        {project.status === "rejected" && lastReview ? (
          <Alert variant="destructive" role="alert">
            <AlertTitle>A moderação pediu ajustes</AlertTitle>
            <AlertDescription>{lastReview.note}</AlertDescription>
          </Alert>
        ) : null}
        {project.status === "in_progress" ? (
          <Alert role="status">
            <AlertDescription>
              Todas as vagas foram preenchidas. Acompanhe e confirme a conclusão em{" "}
              <Link href="/contratacoes" className="underline underline-offset-4">
                Contratações
              </Link>
              .
            </AlertDescription>
          </Alert>
        ) : null}
        {project.status === "in_review" ? (
          <Alert role="status">
            <AlertDescription>Seu projeto está aguardando a revisão da moderação. Volte a esta página para ver a decisão.</AlertDescription>
          </Alert>
        ) : null}

        <dl className="grid gap-4 panel p-5 sm:grid-cols-3">
          <div className="grid gap-1">
            <dt className="text-sm text-muted-foreground">Remuneração</dt>
            <dd className="font-medium">{formatRange(project.remuneration_min_cents, project.remuneration_max_cents)}</dd>
          </div>
          <div className="grid gap-1">
            <dt className="text-sm text-muted-foreground">Vagas ({project.modality === "team" ? "projeto de equipe" : "projeto individual"})</dt>
            <dd className="font-medium">
              {project.slots}
              {hiredCount > 0 ? ` (${hiredCount} contratada${hiredCount > 1 ? "s" : ""})` : ""}
            </dd>
          </div>
          {project.payment_note ? (
            <div className="grid gap-1">
              <dt className="text-sm text-muted-foreground">Sobre o pagamento</dt>
              <dd>{project.payment_note}</dd>
            </div>
          ) : null}
          {project.difficulty ? (
            <div className="grid gap-1">
              <dt className="text-sm text-muted-foreground">Nível desejado</dt>
              <dd>{EXPERIENCE_LABELS[project.difficulty]}</dd>
            </div>
          ) : null}
          {project.deadline ? (
            <div className="grid gap-1">
              <dt className="text-sm text-muted-foreground">Prazo</dt>
              <dd>{dateFormat.format(new Date(`${project.deadline}T00:00:00`))}</dd>
            </div>
          ) : null}
        </dl>
        <p className="whitespace-pre-line">{project.description}</p>

        <div className="flex flex-wrap items-start gap-3">
          {EDITABLE.includes(project.status) ? (
            <Button asChild variant="outline" size="sm">
              <Link href={`/meus-projetos/${project.id}/editar`}>Editar</Link>
            </Button>
          ) : null}
          {SUBMITTABLE.includes(project.status) ? (
            <ConfirmActionForm
              action={submitProjectAction.bind(null, project.id)}
              label="Enviar para revisão"
              pendingLabel="Enviando…"
              variant="default"
            />
          ) : null}
          {project.status === "published" ? (
            <>
              <Button asChild variant="outline" size="sm">
                <Link href={`/projetos/${project.id}`}>Ver página pública</Link>
              </Button>
              <ConfirmActionForm
                action={closeProjectAction.bind(null, project.id)}
                label="Parar de receber propostas"
                pendingLabel="Fechando…"
                confirmMessage="Fechar o projeto para novas propostas?"
              />
            </>
          ) : null}
          {project.status !== "cancelled" && project.status !== "completed" ? (
            <ConfirmActionForm
              action={cancelProjectAction.bind(null, project.id)}
              label="Cancelar projeto"
              pendingLabel="Cancelando…"
              confirmMessage="Cancelar este projeto? As propostas pendentes e pré-selecionadas serão retiradas e a ação não pode ser desfeita."
            />
          ) : null}
        </div>
      </section>

      <section className="grid gap-4" aria-labelledby="propostas">
        <h2 id="propostas" className="text-xl font-semibold">
          Propostas recebidas ({proposals.filter((p) => REVIEWABLE_PROPOSAL.includes(p.status)).length} para analisar)
        </h2>
        {proposals.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-6 text-center text-muted-foreground">
            {project.status === "published"
              ? "Nenhuma proposta ainda. Quando um desenvolvedor propor, ela aparece aqui."
              : "O projeto só recebe propostas depois de publicado."}
          </div>
        ) : (
          <ul className="grid gap-4">
            {proposals.map((proposal) => (
              <li key={proposal.id} className="grid gap-2 panel p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-medium">
                    {proposal.team ? <span>Equipe {proposal.team.name} · liderança: </span> : null}
                    {proposal.developer ? (
                      <Link href={`/desenvolvedores/${proposal.developer.id}`} className="underline-offset-4 hover:underline">
                        {proposal.developer.display_name}
                      </Link>
                    ) : (
                      "Desenvolvedor"
                    )}
                  </h3>
                  <ProposalStatusBadge status={proposal.status} />
                </div>
                <p className="text-sm text-muted-foreground">Enviada em {dateFormat.format(new Date(proposal.created_at))}</p>
                <p className="whitespace-pre-line">{proposal.message}</p>
                {canReview && REVIEWABLE_PROPOSAL.includes(proposal.status) ? (
                  <div className="flex flex-wrap items-start gap-3">
                    <ConfirmActionForm
                      action={acceptProposalAction.bind(null, proposal.id)}
                      label="Aceitar e contratar"
                      pendingLabel="Contratando…"
                      variant="default"
                      confirmMessage="Aceitar esta proposta e registrar a contratação? Se for a última vaga, as demais propostas serão marcadas como não selecionadas."
                    />
                    {proposal.status === "pending" ? (
                      <ConfirmActionForm
                        action={shortlistProposalAction.bind(null, proposal.id)}
                        label="Pré-selecionar"
                        pendingLabel="Salvando…"
                      />
                    ) : null}
                    <ConfirmActionForm
                      action={rejectProposalAction.bind(null, proposal.id)}
                      label="Não selecionar"
                      pendingLabel="Salvando…"
                      confirmMessage="Marcar esta proposta como não selecionada?"
                    />
                  </div>
                ) : null}
                {proposal.status !== "withdrawn" && proposal.status !== "rejected" ? (
                  conversationIds.get(proposal.id) ? (
                    <Button asChild variant="outline" size="sm" className="justify-self-start">
                      <Link href={`/conversas/${conversationIds.get(proposal.id)}`}>Abrir conversa</Link>
                    </Button>
                  ) : (
                    <form action={startConversationAction.bind(null, proposal.id)}>
                      <Button type="submit" variant="outline" size="sm">
                        Conversar
                      </Button>
                    </form>
                  )
                ) : null}
                <ReportButton action={createReportAction.bind(null, "proposal", proposal.id)} label="Denunciar proposta" id={`report-${proposal.id}`} />
                {contractIds.get(proposal.id) ? (
                  <Button asChild variant="outline" size="sm" className="justify-self-start">
                    <Link href={`/contratacoes/${contractIds.get(proposal.id)}`}>Ver contratação</Link>
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm text-muted-foreground">
          A Nova não processa pagamentos. O acordo financeiro é feito diretamente entre você e o desenvolvedor.
        </p>
      </section>

      {invitations.length > 0 ? (
        <section className="grid gap-4" aria-labelledby="convites-enviados">
          <h3 id="convites-enviados" className="text-xl font-semibold">
            Convites enviados
          </h3>
          <ul className="grid gap-3">
            {invitations.map((invitation) => (
              <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 panel p-4">
                <div className="grid gap-0.5">
                  <p className="font-medium">{invitation.target_name ?? "Perfil removido"}</p>
                  <p className="text-sm text-muted-foreground">
                    {invitation.target_kind === "team" ? "Equipe" : "Programador(a)"} · {INVITATION_STATUS_LABELS[invitation.status]} · {dateFormat.format(new Date(invitation.created_at))}
                  </p>
                </div>
                {invitation.status === "pending" ? (
                  <ConfirmActionForm action={cancelProjectInvitationAction.bind(null, invitation.id)} label="Cancelar convite" pendingLabel="Cancelando…" ariaLabel={`Cancelar convite: ${invitation.target_name ?? "perfil"}`} />
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
