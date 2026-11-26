"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { idleState, type ActionState } from "@/features/identity/types";

type ProposalFormProps = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
};

export function ProposalForm({ action }: ProposalFormProps) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const error = state.fieldErrors?.message?.[0];

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="message">Sua proposta</Label>
        <Textarea
          id="message"
          name="message"
          rows={6}
          required
          maxLength={2000}
          defaultValue={state.values?.message}
          aria-invalid={error ? true : undefined}
          aria-describedby={["message-hint", error ? "message-error" : null].filter(Boolean).join(" ")}
        />
        <p id="message-hint" className="text-sm text-muted-foreground">
          Conte por que você é a pessoa certa e como pretende fazer. A mensagem não pode ser editada depois de enviada,
          mas você pode retirá-la.
        </p>
        {error ? (
          <p id="message-error" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      <Button type="submit" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? "Enviando…" : "Enviar proposta"}
      </Button>
    </form>
  );
}
