"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { idleState, type ActionState } from "@/features/identity/types";
import { MEASURE_TYPE_LABEL, MEASURES_REQUIRING_EXPIRY, type MeasureType } from "../schemas";

type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/** Staff applies a measure to a user. `measures` is already filtered to what this staff member may apply. */
export function ApplyMeasureForm({ action, measures }: { action: FormAction; measures: readonly MeasureType[] }) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const justificationError = state.fieldErrors?.justification?.[0];
  const expiresAtError = state.fieldErrors?.expiresAt?.[0];

  return (
    <form action={formAction} className="grid gap-3" noValidate>
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="measure">Medida</Label>
        <select
          id="measure"
          name="measure"
          required
          defaultValue={state.values?.measure ?? measures[0]}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          {measures.map((measure) => (
            <option key={measure} value={measure}>
              {MEASURE_TYPE_LABEL[measure]}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="justification">Justificativa</Label>
        <Textarea
          id="justification"
          name="justification"
          rows={3}
          required
          maxLength={1000}
          defaultValue={state.values?.justification}
          aria-invalid={justificationError ? true : undefined}
        />
        {justificationError ? <p className="text-sm text-destructive">{justificationError}</p> : null}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="evidence">Evidências (opcional)</Label>
        <Textarea id="evidence" name="evidence" rows={2} maxLength={1000} defaultValue={state.values?.evidence} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="expiresAt">Prazo de término</Label>
        <input
          id="expiresAt"
          name="expiresAt"
          type="date"
          defaultValue={state.values?.expiresAt}
          aria-invalid={expiresAtError ? true : undefined}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        />
        <p className="text-xs text-muted-foreground">
          Obrigatório para {MEASURE_TYPE_LABEL[MEASURES_REQUIRING_EXPIRY[0]]} e {MEASURE_TYPE_LABEL[MEASURES_REQUIRING_EXPIRY[1]]}.
        </p>
        {expiresAtError ? <p className="text-sm text-destructive">{expiresAtError}</p> : null}
      </div>
      <Button type="submit" size="sm" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? "Aplicando…" : "Aplicar medida"}
      </Button>
    </form>
  );
}

/** The affected person contests a measure. Hidden once already appealed (checked by the caller). */
export function AppealMeasureForm({ action }: { action: FormAction }) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const textError = state.fieldErrors?.text?.[0];

  return (
    <form action={formAction} className="grid gap-3" noValidate>
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="text">Sua contestação</Label>
        <Textarea
          id="text"
          name="text"
          rows={3}
          required
          maxLength={1000}
          defaultValue={state.values?.text}
          aria-invalid={textError ? true : undefined}
        />
        {textError ? <p className="text-sm text-destructive">{textError}</p> : null}
      </div>
      <Button type="submit" size="sm" variant="outline" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? "Enviando…" : "Contestar"}
      </Button>
    </form>
  );
}
