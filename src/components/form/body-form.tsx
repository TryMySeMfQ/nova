"use client";

import { useActionState, useEffect, useRef } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { idleState, type ActionState } from "@/features/identity/types";

type BodyFormProps = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  label: string;
  submitLabel: string;
  pendingLabel: string;
  maxLength: number;
  rows?: number;
  /** Used to give the field a unique id when a page has more than one. */
  id?: string;
};

/** A text box with a send button, for comments and chat messages. Clears itself on success. */
export function BodyForm({ action, label, submitLabel, pendingLabel, maxLength, rows = 3, id = "body" }: BodyFormProps) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const formRef = useRef<HTMLFormElement>(null);
  const error = state.fieldErrors?.body?.[0];

  useEffect(() => {
    if (state.status === "success") formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="grid gap-3" noValidate>
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor={id}>{label}</Label>
        <Textarea
          id={id}
          name="body"
          rows={rows}
          required
          maxLength={maxLength}
          defaultValue={state.status === "error" ? state.values?.body : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        {error ? (
          <p id={`${id}-error`} className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      <Button type="submit" size="sm" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? pendingLabel : submitLabel}
      </Button>
    </form>
  );
}
