import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ConfirmActionForm } from "@/components/form/confirm-action-form";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cancelContractAction, confirmCompletionAction } from "@/features/contracts/actions";
import { CancelContractForm } from "@/features/contracts/components/cancel-contract-form";
import { ContractStatusBadge } from "@/features/contracts/components/contract-status-badge";
import { getContract } from "@/features/contracts/server/queries";
import { requireViewer } from "@/features/identity/server/viewer";
import { formatRange } from "@/features/projects/money";
import { createReportAction } from "@/features/reports/actions";
import { submitReviewAction } from "@/features/reviews/actions";
import { ContractReviews, type Reviewee } from "@/features/reviews/components/contract-reviews";
import { isReviewWindowOpen } from "@/features/reviews/schemas";
import { listContractReviews } from "@/features/reviews/server/queries";
import { createTaskAction, deleteTaskAction, setTaskStatusAction, updateTaskAction } from "@/features/tasks/actions";
import { TaskBoard } from "@/features/tasks/components/task-board";
import type { TaskStatus } from "@/features/tasks/schemas";
import { listContractTasks } from "@/features/tasks/server/queries";

export const metadata: Metadata = { title: "Contratação", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long", year: "numeric" });

export default function ContractPage({ params }: PageProps<"/contratacoes/[id]">) {
  return (
    <PageShell breadcrumbs={[{ label: "Contratações", href: "/contratacoes" }, { label: "Contratação" }]} title="Contratação" width="wide">
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <Contract params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Contract({ params }: { params: PageProps<"/contratacoes/[id]">["params"] }) {
  const { id } = await params;
  const viewer = await requireViewer(`/contratacoes/${id}`);
  const contract = await getContract(id);
  // RLS returns the row only to the two parties.
  if (!contract) notFound();

  const terms = contract.terms_snapshot;
  const isClient = viewer.id === contract.client_id;
  const developers = contract.participants.map((p) => p.developer).filter((d) => d !== null);
  const myConfirmation = isClient ? contract.client_confirmed_at : contract.developer_confirmed_at;
  const otherConfirmation = isClient ? contract.developer_confirmed_at : contract.client_confirmed_at;
  // The contractor reviews each developer hired; a developer reviews the contractor (D-57).
  const reviewees: Reviewee[] = isClient
    ? developers.map((d) => ({ id: d.id, name: d.display_name }))
    : [{ id: contract.client_id, name: contract.client?.display_name ?? "o contratante" }];
  const reviews = contract.status === "completed" ? await listContractReviews(contract.id) : [];
  const tasks = await listContractTasks(contract.id);
  const taskParticipants = developers.map((d) => ({ id: d.id, name: d.display_name }));

  return (
    <div className="grid gap-8">
      <section className="grid gap-4" aria-labelledby="resumo">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="resumo" className="text-2xl font-semibold">
            {terms.project_title}
          </h2>
          <ContractStatusBadge status={contract.status} />
        </div>

        <dl className="grid gap-4 panel p-5 sm:grid-cols-2">
          <div className="grid gap-1">
            <dt className="text-sm text-muted-foreground">Contratante</dt>
            <dd className="font-medium">{contract.client?.display_name ?? "Não informado"}</dd>
          </div>
          {terms.team_name ? (
            <div className="grid gap-1">
              <dt className="text-sm text-muted-foreground">Equipe</dt>
              <dd className="font-medium">{terms.team_name}</dd>
            </div>
          ) : null}
          <div className="grid gap-1">
            <dt className="text-sm text-muted-foreground">{terms.team_name ? "Integrantes" : "Desenvolvedor"}</dt>
            <dd className="font-medium">
              {developers.length === 0
                ? "Não informado"
                : developers.map((d, index) => (
                    <span key={d.id}>
                      {index > 0 ? ", " : null}
                      <Link href={`/desenvolvedores/${d.id}`} className="underline-offset-4 hover:underline">
                        {d.display_name}
                      </Link>
                    </span>
                  ))}
            </dd>
          </div>
          <div className="grid gap-1">
            <dt className="text-sm text-muted-foreground">Contratada em</dt>
            <dd>{dateFormat.format(new Date(contract.created_at))}</dd>
          </div>
        </dl>
      </section>

      <section className="grid gap-4" aria-labelledby="condicoes">
        <h2 id="condicoes" className="text-xl font-semibold">
          Condições aceitas
        </h2>
        <p className="text-sm text-muted-foreground">
          Este é o registro do que foi aceito em {dateFormat.format(new Date(terms.accepted_at))}. Ele não muda, mesmo que o
          projeto seja alterado depois.
        </p>
        <dl className="grid gap-4 panel p-5 sm:grid-cols-2">
          <div className="grid gap-1">
            <dt className="text-sm text-muted-foreground">Remuneração</dt>
            <dd className="font-medium">{formatRange(terms.remuneration_min_cents, terms.remuneration_max_cents)}</dd>
          </div>
          {terms.payment_note ? (
            <div className="grid gap-1">
              <dt className="text-sm text-muted-foreground">Sobre o pagamento</dt>
              <dd>{terms.payment_note}</dd>
            </div>
          ) : null}
        </dl>
        <div className="grid gap-1">
          <h3 className="text-sm text-muted-foreground">Descrição do projeto</h3>
          <p className="whitespace-pre-line">{terms.project_description}</p>
        </div>
        <div className="grid gap-1">
          <h3 className="text-sm text-muted-foreground">Mensagem da proposta</h3>
          <p className="whitespace-pre-line">{terms.proposal_message}</p>
        </div>
        <p className="text-sm text-muted-foreground">
          A Nova não processa pagamentos nem garante o acordo financeiro, que é feito diretamente entre as partes.
        </p>
      </section>

      <TaskBoard
        tasks={tasks}
        participants={taskParticipants}
        readOnly={contract.status !== "active"}
        createAction={createTaskAction.bind(null, contract.id)}
        updateAction={(taskId) => updateTaskAction.bind(null, contract.id, taskId)}
        moveAction={(taskId, status: TaskStatus) => setTaskStatusAction.bind(null, contract.id, taskId, status)}
        deleteAction={(taskId) => deleteTaskAction.bind(null, contract.id, taskId)}
      />

      {contract.status === "active" ? (
        <section className="grid gap-4" aria-labelledby="conclusao">
          <h2 id="conclusao" className="text-xl font-semibold">
            Conclusão
          </h2>
          <ul className="grid gap-1 text-sm">
            <li>
              Sua confirmação:{" "}
              <strong>{myConfirmation ? `registrada em ${dateFormat.format(new Date(myConfirmation))}` : "pendente"}</strong>
            </li>
            <li>
              Confirmação da outra parte:{" "}
              <strong>
                {otherConfirmation ? `registrada em ${dateFormat.format(new Date(otherConfirmation))}` : "pendente"}
              </strong>
            </li>
          </ul>
          <p className="text-sm text-muted-foreground">
            A contratação só é concluída quando as duas partes confirmam. Em contratações de equipe, quem confirma e cancela pela equipe é a liderança.
          </p>
          <div className="flex flex-wrap items-start gap-3">
            {myConfirmation ? null : (
              <ConfirmActionForm
                action={confirmCompletionAction.bind(null, contract.id)}
                label="Confirmar conclusão"
                pendingLabel="Confirmando…"
                variant="default"
                confirmMessage="Confirmar que o trabalho foi concluído?"
              />
            )}
          </div>
          <details className="panel p-5">
            <summary className="cursor-pointer font-medium">Cancelar contratação</summary>
            <div className="mt-4">
              <CancelContractForm action={cancelContractAction.bind(null, contract.id)} />
            </div>
          </details>
        </section>
      ) : null}

      {contract.status === "completed" && contract.completed_at ? (
        <Alert role="status">
          <AlertTitle>Contratação concluída</AlertTitle>
          <AlertDescription>As duas partes confirmaram em {dateFormat.format(new Date(contract.completed_at))}.</AlertDescription>
        </Alert>
      ) : null}

      {contract.status === "completed" && contract.completed_at ? (
        <ContractReviews
          viewerId={viewer.id}
          reviewees={reviewees}
          reviews={reviews}
          completedAt={contract.completed_at}
          windowOpen={isReviewWindowOpen(contract.completed_at)}
          submitAction={(revieweeId) => submitReviewAction.bind(null, contract.id, revieweeId)}
          reportAction={(reviewId) => createReportAction.bind(null, "review", reviewId)}
        />
      ) : null}

      {contract.status === "cancelled" ? (
        <Alert variant="destructive" role="status">
          <AlertTitle>Contratação cancelada</AlertTitle>
          <AlertDescription>
            {contract.cancelled_at ? `Cancelada em ${dateFormat.format(new Date(contract.cancelled_at))}. ` : null}
            Motivo: {contract.cancel_reason}
          </AlertDescription>
        </Alert>
      ) : null}

      <Button asChild variant="outline" className="justify-self-start">
        <Link href="/contratacoes">Voltar às contratações</Link>
      </Button>
    </div>
  );
}
