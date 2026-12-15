"use client";

import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { ArrowRight, Check, GripVertical, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar } from "@/components/layout/avatar";
import type { ActionState } from "@/features/identity/types";
import { TASK_STATUS_LABEL, TASK_STATUSES, type TaskStatus } from "../../schemas";
import type { TaskRow } from "../../server/queries";
import { RoughBox } from "./rough-box";
import { SketchyActionButton } from "./sketchy-action-button";
import { sketchyFont } from "./sketchy-font";
import { SketchyTaskForm } from "./sketchy-task-form";

type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;
type Participant = { id: string; name: string };

const COLUMN_ICON: Record<TaskStatus, typeof Plus> = { todo: Plus, doing: ArrowRight, done: Check };
const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" });

function seedOf(text: string) {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return Math.abs(hash) || 1;
}

/**
 * Hand-drawn (Excalidraw-style), draggable version of the task board. Explicit, scoped
 * exception to D-99 (the calm "trabalho" register) requested for this one screen only — see
 * RoughBox. The "Mover para X" buttons stay as the keyboard/screen-reader way to move a task;
 * dragging is a pointer-only convenience on top of them.
 */
export function SketchyTaskBoard({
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
  /** Already bound to the contract (e.g. `createTaskAction.bind(null, contractId)`). */
  createAction: FormAction;
  /** Already bound to the contract; this component binds the task id itself. */
  updateAction: (taskId: string, prev: ActionState, formData: FormData) => Promise<ActionState>;
  moveAction: (taskId: string, status: TaskStatus) => Promise<ActionState>;
  deleteAction: (taskId: string) => Promise<ActionState>;
  readOnly?: boolean;
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  function handleDragEnd(event: DragEndEvent) {
    if (readOnly) return;
    const taskId = event.active.id as string;
    const over = event.over?.id as TaskStatus | undefined;
    const task = tasks.find((t) => t.id === taskId);
    if (!over || !task || task.status === over) return;
    void moveAction(taskId, over);
  }

  return (
    <section className={sketchyFont.className} aria-labelledby="tarefas">
      <div
        style={{
          position: "relative",
          color: "#101326",
          background: "#FFFDF6",
          backgroundImage: "repeating-linear-gradient(#FFFDF6 0 27px, #DCE6F2 27px 28px)",
          borderRadius: 16,
          padding: "24px 24px 24px 56px",
          display: "grid",
          gap: 20,
        }}
      >
        <span aria-hidden="true" style={{ position: "absolute", left: 32, top: 0, bottom: 0, width: 2, background: "#E8A6A6" }} />

        <h2 id="tarefas" className="w-fit text-2xl">
          <span style={{ background: "#C6F432", padding: "1px 8px", borderRadius: 2, display: "inline-block", transform: "rotate(-0.6deg)" }}>
            Quadro de tarefas
          </span>
        </h2>

        {readOnly ? (
          <p className="text-base">Esta contratação não está mais em andamento: o quadro é só leitura.</p>
        ) : (
          <details>
            <summary className="w-fit list-none">
              <RoughBox seed={seedOf("new-task")} fill="#FFF8E7" roughness={1.8} strokeWidth={1.6} className="w-fit cursor-pointer">
                <span className="block px-4 py-2 text-base">+ Nova tarefa</span>
              </RoughBox>
            </summary>
            <div className="mt-4 max-w-md">
              <SketchyTaskForm
                action={createAction}
                participants={participants}
                submitLabel="Criar tarefa"
                pendingLabel="Criando…"
                formId="create"
              />
            </div>
          </details>
        )}

        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <div className="grid gap-5 md:grid-cols-3">
            {TASK_STATUSES.map((status) => (
              <Column key={status} status={status} count={tasks.filter((t) => t.status === status).length} readOnly={readOnly}>
                {tasks
                  .filter((t) => t.status === status)
                  .map((task) => (
                    <Card
                      key={task.id}
                      task={task}
                      participants={participants}
                      updateAction={updateAction}
                      moveAction={moveAction}
                      deleteAction={deleteAction}
                      readOnly={readOnly}
                    />
                  ))}
              </Column>
            ))}
          </div>
        </DndContext>
      </div>
    </section>
  );
}

function TaskCheckbox({ done, seed }: { done: boolean; seed: number }) {
  return (
    <RoughBox seed={seed} fill={done ? "#C6F432" : "#FFFFFF"} roughness={1.3} strokeWidth={1.3} className="mt-0.5 shrink-0" style={{ width: 20, height: 20 }}>
      <div style={{ width: 20, height: 20, display: "grid", placeItems: "center" }}>
        {done ? <Check size={14} aria-hidden="true" style={{ color: "#101326" }} /> : null}
      </div>
    </RoughBox>
  );
}

function Column({
  status,
  count,
  readOnly,
  children,
}: {
  status: TaskStatus;
  count: number;
  readOnly: boolean;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status, disabled: readOnly });
  const Icon = COLUMN_ICON[status];
  return (
    <div
      ref={setNodeRef}
      className="grid gap-3 rounded-2xl p-2"
      style={{ background: isOver ? "#FFF8E7" : "transparent", minHeight: 120 }}
    >
      <p className="flex items-center gap-2 text-lg">
        <Icon aria-hidden="true" size={20} />
        {TASK_STATUS_LABEL[status]} ({count})
      </p>
      <div className="grid gap-4">
        {count === 0 ? <p className="text-sm" style={{ color: "#5B5E78" }}>Nada por aqui.</p> : null}
        {children}
      </div>
    </div>
  );
}

function Card({
  task,
  participants,
  updateAction,
  moveAction,
  deleteAction,
  readOnly,
}: {
  task: TaskRow;
  participants: Participant[];
  updateAction: (taskId: string, prev: ActionState, formData: FormData) => Promise<ActionState>;
  moveAction: (taskId: string, status: TaskStatus) => Promise<ActionState>;
  deleteAction: (taskId: string) => Promise<ActionState>;
  readOnly: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    disabled: readOnly,
  });
  const seed = seedOf(task.id);
  const rotate = ((seed % 5) - 2) * 0.6;

  return (
    <div
      ref={setNodeRef}
      style={{ transform: transform ? CSS.Translate.toString(transform) : undefined, opacity: isDragging ? 0.5 : 1 }}
    >
      <RoughBox seed={seed} rotate={rotate} roughness={2} strokeWidth={1.75}>
        <div className="grid gap-2 p-4 pr-8">
          {readOnly ? null : (
            <span
              {...listeners}
              {...attributes}
              aria-hidden="true"
              tabIndex={-1}
              style={{ position: "absolute", top: 8, right: 8, touchAction: "none", cursor: "grab" }}
            >
              <GripVertical size={16} style={{ color: "#9298AD" }} />
            </span>
          )}
          <div className="flex items-start gap-2">
            <TaskCheckbox done={task.status === "done"} seed={seed} />
            <p className="text-lg">{task.title}</p>
          </div>
          <div className="flex items-center gap-2">
            {task.assignee ? <Avatar name={task.assignee.display_name} className="size-6 text-[10px]" /> : null}
            <span className="text-sm" style={{ color: "#5B5E78" }}>
              {task.assignee?.display_name ?? "Sem responsável"}
            </span>
          </div>
          {task.due_date ? (
            <p className="text-sm" style={{ color: "#5B5E78" }}>
              Prazo: {dateFormat.format(new Date(`${task.due_date}T00:00:00`))}
            </p>
          ) : null}
          {task.description ? <p className="text-sm">{task.description}</p> : null}

          {readOnly ? null : (
            <>
              <div className="flex flex-wrap gap-2 pt-1">
                {TASK_STATUSES.filter((other) => other !== task.status).map((other) => (
                  <SketchyActionButton
                    key={other}
                    action={() => moveAction(task.id, other)}
                    label={`→ ${TASK_STATUS_LABEL[other]}`}
                    pendingLabel="Movendo…"
                    seed={seedOf(`${task.id}-${other}`)}
                  />
                ))}
              </div>
              <details>
                <summary className="cursor-pointer text-sm" style={{ color: "#5B5E78" }}>
                  Editar
                </summary>
                <div className="mt-3 grid gap-3">
                  <SketchyTaskForm
                    action={(prev, formData) => updateAction(task.id, prev, formData)}
                    participants={participants}
                    defaults={{
                      title: task.title,
                      description: task.description ?? "",
                      assignedTo: task.assigned_to ?? "",
                      dueDate: task.due_date ?? "",
                    }}
                    submitLabel="Salvar"
                    pendingLabel="Salvando…"
                    formId={task.id}
                  />
                  <SketchyActionButton
                    action={() => deleteAction(task.id)}
                    label="Excluir tarefa"
                    pendingLabel="Excluindo…"
                    fill="#FAECE7"
                    seed={seedOf(`${task.id}-delete`)}
                    confirmMessage="Excluir esta tarefa?"
                  />
                </div>
              </details>
            </>
          )}
        </div>
      </RoughBox>
    </div>
  );
}
