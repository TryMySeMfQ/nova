"use client";

import { useActionState } from "react";
import { idleState, type ActionState } from "@/features/identity/types";
import { RoughBox } from "./rough-box";

type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

export type SketchyTaskFormDefaults = { title?: string; description?: string; assignedTo?: string; dueDate?: string };

const fieldBox = "w-full bg-transparent px-3 py-2 text-base outline-none";

function seedOf(text: string) {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return Math.abs(hash) || 1;
}

export function SketchyTaskForm({
  action,
  participants,
  defaults,
  submitLabel,
  pendingLabel,
  formId,
}: {
  action: FormAction;
  participants: { id: string; name: string }[];
  defaults?: SketchyTaskFormDefaults;
  submitLabel: string;
  pendingLabel: string;
  /** Used to seed the sketchy borders so they do not re-wobble on every keystroke. */
  formId: string;
}) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const titleError = state.fieldErrors?.title?.[0];
  const assignedToError = state.fieldErrors?.assignedTo?.[0];
  const dueDateError = state.fieldErrors?.dueDate?.[0];

  return (
    <form action={formAction} className="grid gap-3" noValidate>
      {state.message ? (
        <p className={state.status === "error" ? "text-sm text-[#C4262E]" : "text-sm text-[#12794F]"} role="status">
          {state.message}
        </p>
      ) : null}

      <label className="grid gap-1 text-sm">
        Título
        <RoughBox seed={seedOf(`${formId}-title`)} roughness={1.4} strokeWidth={1.4}>
          <input
            name="title"
            required
            maxLength={200}
            defaultValue={state.values?.title ?? defaults?.title}
            aria-invalid={titleError ? true : undefined}
            className={fieldBox}
          />
        </RoughBox>
        {titleError ? <span className="text-sm text-[#C4262E]">{titleError}</span> : null}
      </label>

      <label className="grid gap-1 text-sm">
        Descrição (opcional)
        <RoughBox seed={seedOf(`${formId}-description`)} roughness={1.4} strokeWidth={1.4}>
          <textarea
            name="description"
            rows={2}
            maxLength={2000}
            defaultValue={state.values?.description ?? defaults?.description}
            className={fieldBox}
          />
        </RoughBox>
      </label>

      <label className="grid gap-1 text-sm">
        Responsável
        <RoughBox seed={seedOf(`${formId}-assignee`)} roughness={1.4} strokeWidth={1.4}>
          <select
            name="assignedTo"
            defaultValue={state.values?.assignedTo ?? defaults?.assignedTo ?? ""}
            aria-invalid={assignedToError ? true : undefined}
            className={fieldBox}
          >
            <option value="">Sem responsável</option>
            {participants.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </RoughBox>
        {assignedToError ? <span className="text-sm text-[#C4262E]">{assignedToError}</span> : null}
      </label>

      <label className="grid gap-1 text-sm">
        Prazo (opcional)
        <RoughBox seed={seedOf(`${formId}-due`)} roughness={1.4} strokeWidth={1.4} className="w-fit">
          <input
            name="dueDate"
            type="date"
            defaultValue={state.values?.dueDate ?? defaults?.dueDate ?? ""}
            aria-invalid={dueDateError ? true : undefined}
            className={`${fieldBox} w-fit`}
          />
        </RoughBox>
        {dueDateError ? <span className="text-sm text-[#C4262E]">{dueDateError}</span> : null}
      </label>

      <button type="submit" disabled={pending} aria-busy={pending} className="w-fit">
        <RoughBox seed={seedOf(`${formId}-submit`)} fill="#C6F432" roughness={1.6} strokeWidth={1.6}>
          <span className="block px-4 py-2 text-base font-bold">{pending ? pendingLabel : submitLabel}</span>
        </RoughBox>
      </button>
    </form>
  );
}
