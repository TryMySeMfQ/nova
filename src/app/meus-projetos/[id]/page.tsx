import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ConfirmActionForm } from "@/components/form/confirm-action-form";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { requireClient } from "@/features/identity/server/viewer";
import { cancelProjectAction, closeProjectAction, submitProjectAction } from "@/features/projects/actions";
import { ProjectStatusBadge, ProposalStatusBadge } from "@/features/projects/components/status-badge";
import { formatRange } from "@/features/projects/money";
import { getOwnProjectDetail } from "@/features/projects/server/queries";
import { EDITABLE, SUBMITTABLE } from "@/features/projects/status";

export const metadata: Metadata = { title: "Projeto", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" });

export default function OwnProjectPage({ params }: PageProps<"/meus-projetos/[id]">) {
  return (
    <PageShell title="Meu projeto" width="wide">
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
        {project.status === "in_review" ? (
          <Alert role="status">
            <AlertDescription>Seu projeto está aguardando a revisão da moderação. Volte a esta página para ver a decisão.</AlertDescription>
          </Alert>
        ) : null}

        <dl className="grid gap-4 rounded-xl border border-border p-5 sm:grid-cols-3">
          <div className="grid gap-1">
            <dt className="text-sm text-muted-foreground">Remuneração</dt>
            <dd className="font-medium">{formatRange(project.remuneration_min_cents, project.remuneration_max_cents)}</dd>
          </div>
          <div className="grid gap-1">
            <dt className="text-sm text-muted-foreground">Vagas</dt>
            <dd className="font-medium">{project.slots}</dd>
          </div>
          {project.payment_note ? (
            <div className="grid gap-1">
              <dt className="text-sm text-muted-foreground">Sobre o pagamento</dt>
              <dd>{project.payment_note}</dd>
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
          {project.status !== "cancelled" ? (
            <ConfirmActionForm
              action={cancelProjectAction.bind(null, project.id)}
              label="Cancelar projeto"
              pendingLabel="Cancelando…"
              confirmMessage="Cancelar este projeto? As propostas pendentes serão retiradas e a ação não pode ser desfeita."
            />
          ) : null}
        </div>
      </section>

      <section className="grid gap-4" aria-labelledby="propostas">
        <h2 id="propostas" className="text-xl font-semibold">
          Propostas recebidas ({proposals.filter((p) => p.status === "pending").length} ativas)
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
              <li key={proposal.id} className="grid gap-2 rounded-xl border border-border p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-medium">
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
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm text-muted-foreground">
          Aceitar propostas e registrar a contratação ainda não está disponível. Será a próxima etapa.
        </p>
      </section>
    </div>
  );
}
