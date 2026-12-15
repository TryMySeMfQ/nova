import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { ContractWorkspaceNav } from "@/features/contracts/components/workspace-nav";
import { getContract } from "@/features/contracts/server/queries";
import { requireViewer } from "@/features/identity/server/viewer";
import { createTaskAction, deleteTaskAction, setTaskStatusAction, updateTaskAction } from "@/features/tasks/actions";
import { SketchyTaskBoard } from "@/features/tasks/components/sketchy/sketchy-task-board";
import { listContractTasks } from "@/features/tasks/server/queries";

export const metadata: Metadata = { title: "Tarefas", robots: { index: false } };

export default function ContractTasksPage({ params }: PageProps<"/contratacoes/[id]/tarefas">) {
  return (
    <PageShell breadcrumbs={[{ label: "Contratações", href: "/contratacoes" }, { label: "Tarefas" }]} title="Tarefas" width="wide">
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <ContractTasks params={params} />
      </Suspense>
    </PageShell>
  );
}

async function ContractTasks({ params }: { params: PageProps<"/contratacoes/[id]/tarefas">["params"] }) {
  const { id } = await params;
  await requireViewer(`/contratacoes/${id}/tarefas`);
  const contract = await getContract(id);
  // RLS returns the row only to the two parties.
  if (!contract) notFound();

  const developers = contract.participants.map((p) => p.developer).filter((d) => d !== null);
  const taskParticipants = developers.map((d) => ({ id: d.id, name: d.display_name }));
  const tasks = await listContractTasks(contract.id);

  return (
    <div className="grid gap-6">
      <Button asChild variant="outline" className="justify-self-start">
        <Link href={`/contratacoes/${contract.id}`}>← Voltar à contratação</Link>
      </Button>
      <ContractWorkspaceNav contractId={contract.id} active="tarefas" />
      <SketchyTaskBoard
        tasks={tasks}
        participants={taskParticipants}
        readOnly={contract.status !== "active"}
        createAction={createTaskAction.bind(null, contract.id)}
        updateAction={updateTaskAction.bind(null, contract.id)}
        moveAction={setTaskStatusAction.bind(null, contract.id)}
        deleteAction={deleteTaskAction.bind(null, contract.id)}
      />
    </div>
  );
}
