"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { idleState, type ActionState } from "@/features/identity/types";
import {
  REPORT_REASONS,
  REPORT_REASON_LABEL,
  RESOLVE_ACTION_LABEL,
  type ResolveAction,
} from "../schemas";

type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/** A collapsed "Denunciar" control. Works without JavaScript tricks: it is a <details>. */
export function ReportButton({
  action,
  label = "Denunciar",
  id = "report",
}: {
  action: FormAction;
  label?: string;
  /** Prefix for the field ids, so a page can show more than one report form. */
  id?: string;
}) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const reasonError = state.fieldErrors?.reason?.[0];
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted-foreground underline-offset-4 hover:underline">{label}</summary>
      <form action={formAction} className="mt-3 grid max-w-md gap-3 rounded-lg border border-border p-4" noValidate>
        <FormMessage state={state} />
        <div className="grid gap-2">
          <Label htmlFor={`${id}-reason`}>Motivo</Label>
          <select
            id={`${id}-reason`}
            name="reason"
            required
            defaultValue={state.values?.reason ?? ""}
            aria-invalid={reasonError ? true : undefined}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="" disabled>
              Escolha…
            </option>
            {REPORT_REASONS.map((reason) => (
              <option key={reason} value={reason}>
                {REPORT_REASON_LABEL[reason]}
              </option>
            ))}
          </select>
          {reasonError ? <p className="text-sm text-destructive">{reasonError}</p> : null}
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-details`}>Detalhes (opcional)</Label>
          <Textarea id={`${id}-details`} name="details" rows={3} maxLength={1000} defaultValue={state.values?.details} />
        </div>
        <Button type="submit" size="sm" disabled={pending} aria-busy={pending} className="justify-self-start">
          {pending ? "Enviando…" : "Enviar denúncia"}
        </Button>
      </form>
    </details>
  );
}

export function ResolveReportForm({ action, actions }: { action: FormAction; actions: ResolveAction[] }) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const noteError = state.fieldErrors?.note?.[0];
  return (
    <form action={formAction} className="grid gap-3" noValidate>
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="action">Decisão</Label>
        <select
          id="action"
          name="action"
          required
          defaultValue={state.values?.action ?? actions[0]}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          {actions.map((value) => (
            <option key={value} value={value}>
              {RESOLVE_ACTION_LABEL[value]}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="note">Nota da decisão</Label>
        <Textarea
          id="note"
          name="note"
          rows={3}
          required
          maxLength={1000}
          defaultValue={state.values?.note}
          aria-invalid={noteError ? true : undefined}
        />
        {noteError ? <p className="text-sm text-destructive">{noteError}</p> : null}
      </div>
      <Button type="submit" size="sm" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? "Salvando…" : "Encerrar denúncia"}
      </Button>
    </form>
  );
}
