"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { idleState, type ActionState } from "@/features/identity/types";

type CancelContractFormProps = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
};

/** Cancelling needs a written reason, so it is a form instead of a single button. */
export function CancelContractForm({ action }: CancelContractFormProps) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const error = state.fieldErrors?.reason?.[0];

  return (
    <form
      action={formAction}
      className="grid gap-3"
      noValidate
      onSubmit={(event) => {
        if (!window.confirm("Cancelar esta contratação? A ação não pode ser desfeita.")) event.preventDefault();
      }}
    >
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="reason">Motivo do cancelamento</Label>
        <Textarea
          id="reason"
          name="reason"
          rows={3}
          required
          maxLength={1000}
          defaultValue={state.values?.reason}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "reason-error" : undefined}
        />
        {error ? (
          <p id="reason-error" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      <Button type="submit" variant="outline" size="sm" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? "Cancelando…" : "Cancelar contratação"}
      </Button>
    </form>
  );
}
