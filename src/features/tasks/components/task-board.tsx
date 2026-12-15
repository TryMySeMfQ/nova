import { ConfirmActionForm } from "@/components/form/confirm-action-form";
import type { ActionState } from "@/features/identity/types";
import { TASK_STATUS_LABEL, TASK_STATUSES, type TaskStatus } from "../schemas";
import type { TaskRow } from "../server/queries";
import { TaskForm } from "./task-form";

type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;
type Participant = { id: string; name: string };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" });

export function TaskBoard({
  tasks,
  participants,
  createAction,
  updateAction,
  moveAction,
  deleteAction,
  readOnly = false,
}: {
  tasks: TaskRow[];
  participants: Participant[];
  createAction: FormAction;
  updateAction: (taskId: string) => FormAction;
  moveAction: (taskId: string, status: TaskStatus) => () => Promise<ActionState>;
  deleteAction: (taskId: string) => () => Promise<ActionState>;
  /** The contract is no longer active: show the board, but no form changes anything. */
  readOnly?: boolean;
}) {
  return (
    <section className="grid gap-4" aria-labelledby="tarefas">
      <h2 id="tarefas" className="text-xl font-semibold">
        Quadro de tarefas
      </h2>

      {readOnly ? (
        <p className="text-sm text-muted-foreground">Esta contratação não está mais em andamento: o quadro é só leitura.</p>
      ) : (
        <details className="panel p-5">
          <summary className="cursor-pointer font-medium">Nova tarefa</summary>
          <div className="mt-4">
            <TaskForm action={createAction} participants={participants} submitLabel="Criar tarefa" pendingLabel="Criando…" />
          </div>
        </details>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {TASK_STATUSES.map((status) => {
          const columnTasks = tasks.filter((task) => task.status === status);
          return (
            <div key={status} className="grid gap-3" aria-labelledby={`coluna-${status}`}>
              <h3 id={`coluna-${status}`} className="text-sm font-medium text-muted-foreground">
                {TASK_STATUS_LABEL[status]} ({columnTasks.length})
              </h3>
              <ul className="grid gap-3">
                {columnTasks.map((task) => (
                  <li key={task.id} className="grid gap-2 panel p-4">
                    <p className="font-medium">{task.title}</p>
                    <p className="text-sm text-muted-foreground">{task.assignee?.display_name ?? "Sem responsável"}</p>
                    {task.due_date ? (
                      <p className="text-sm text-muted-foreground">Prazo: {dateFormat.format(new Date(`${task.due_date}T00:00:00`))}</p>
                    ) : null}
                    {task.description ? <p className="text-sm whitespace-pre-line">{task.description}</p> : null}

                    {readOnly ? null : (
                      <>
                        <div className="flex flex-wrap gap-2 pt-1">
                          {TASK_STATUSES.filter((other) => other !== status).map((other) => (
                            <ConfirmActionForm
                              key={other}
                              action={moveAction(task.id, other)}
                              label={`Mover para ${TASK_STATUS_LABEL[other]}`}
                              pendingLabel="Movendo…"
                            />
                          ))}
                        </div>

                        <details>
                          <summary className="cursor-pointer text-sm text-muted-foreground">Editar</summary>
                          <div className="mt-3 grid gap-3">
                            <TaskForm
                              action={updateAction(task.id)}
                              participants={participants}
                              defaults={{
                                title: task.title,
                                description: task.description ?? "",
                                assignedTo: task.assigned_to ?? "",
                                dueDate: task.due_date ?? "",
                              }}
                              submitLabel="Salvar"
                              pendingLabel="Salvando…"
                            />
                            <ConfirmActionForm
                              action={deleteAction(task.id)}
                              label="Excluir tarefa"
                              pendingLabel="Excluindo…"
                              variant="destructive"
                              confirmMessage="Excluir esta tarefa?"
                            />
                          </div>
                        </details>
                      </>
                    )}
                  </li>
                ))}
                {columnTasks.length === 0 ? (
                  <li className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
                    Nada por aqui.
                  </li>
                ) : null}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
