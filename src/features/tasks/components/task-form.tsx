"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { SelectField } from "@/components/form/select-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { idleState, type ActionState } from "@/features/identity/types";

type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

export type TaskFormDefaults = { title?: string; description?: string; assignedTo?: string; dueDate?: string };

export function TaskForm({
  action,
  participants,
  defaults,
  submitLabel,
  pendingLabel,
}: {
  action: FormAction;
  participants: { id: string; name: string }[];
  defaults?: TaskFormDefaults;
  submitLabel: string;
  pendingLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const titleError = state.fieldErrors?.title?.[0];
  const assignedToError = state.fieldErrors?.assignedTo?.[0];
  const dueDateError = state.fieldErrors?.dueDate?.[0];

  return (
    <form action={formAction} className="grid gap-3" noValidate>
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="title">Título</Label>
        <Input
          id="title"
          name="title"
          required
          maxLength={200}
          defaultValue={state.values?.title ?? defaults?.title}
          aria-invalid={titleError ? true : undefined}
        />
        {titleError ? <p className="text-sm text-destructive">{titleError}</p> : null}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="description">Descrição (opcional)</Label>
        <Textarea
          id="description"
          name="description"
          rows={3}
          maxLength={2000}
          defaultValue={state.values?.description ?? defaults?.description}
        />
      </div>
      <SelectField
        id="assignedTo"
        label="Responsável"
        emptyLabel="Sem responsável"
        options={participants.map((p) => ({ value: p.id, label: p.name }))}
        defaultValue={state.values?.assignedTo ?? defaults?.assignedTo ?? ""}
        error={assignedToError}
      />
      <div className="grid gap-2">
        <Label htmlFor="dueDate">Prazo (opcional)</Label>
        <input
          id="dueDate"
          name="dueDate"
          type="date"
          defaultValue={state.values?.dueDate ?? defaults?.dueDate ?? ""}
          aria-invalid={dueDateError ? true : undefined}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        />
        {dueDateError ? <p className="text-sm text-destructive">{dueDateError}</p> : null}
      </div>
      <Button type="submit" size="sm" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? pendingLabel : submitLabel}
      </Button>
    </form>
  );
}
