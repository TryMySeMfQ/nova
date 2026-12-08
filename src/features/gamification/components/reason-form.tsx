"use client";

import { useActionState, useId } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { idleState, type ActionState } from "@/features/identity/types";

type ReasonFormProps = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  label: string;
  pendingLabel: string;
  confirmMessage: string;
};

/** An administrative action that needs a written reason (audited). */
export function ReasonForm({ action, label, pendingLabel, confirmMessage }: ReasonFormProps) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const id = useId();
  const error = state.fieldErrors?.reason?.[0];

  return (
    <form
      action={formAction}
      className="grid gap-2"
      noValidate
      onSubmit={(event) => {
        if (!window.confirm(confirmMessage)) event.preventDefault();
      }}
    >
      <FormMessage state={state} />
      <Label htmlFor={`${id}-reason`}>Motivo (fica no registro de auditoria)</Label>
      <Textarea
        id={`${id}-reason`}
        name="reason"
        rows={2}
        required
        maxLength={500}
        defaultValue={state.values?.reason}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="outline" size="sm" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? pendingLabel : label}
      </Button>
    </form>
  );
}
