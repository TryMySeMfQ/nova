"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { idleState, type ActionState } from "@/features/identity/types";

type ReviewFormProps = {
  projectId: string;
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
};

export function ReviewForm({ projectId, action }: ReviewFormProps) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const noteError = state.fieldErrors?.note?.[0];
  const noteId = `note-${projectId}`;

  if (state.status === "success") return <FormMessage state={state} />;

  return (
    <form action={formAction} className="grid gap-3" noValidate>
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor={noteId}>Motivo (obrigatório para rejeitar)</Label>
        <Textarea
          id={noteId}
          name="note"
          rows={3}
          maxLength={1000}
          defaultValue={state.values?.note}
          aria-invalid={noteError ? true : undefined}
          aria-describedby={noteError ? `${noteId}-error` : undefined}
        />
        {noteError ? (
          <p id={`${noteId}-error`} className="text-sm text-destructive">
            {noteError}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" name="decision" value="approve" disabled={pending} aria-busy={pending}>
          Aprovar e publicar
        </Button>
        <Button type="submit" name="decision" value="reject" variant="outline" disabled={pending} aria-busy={pending}>
          Rejeitar com motivo
        </Button>
      </div>
    </form>
  );
}
