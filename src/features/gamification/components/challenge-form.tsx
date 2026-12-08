"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { TextField } from "@/components/form/text-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { idleState, type ActionState } from "@/features/identity/types";
import { CONDITION_LABEL, CONDITION_KINDS } from "../constants";

type ChallengeFormProps = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
};

/** Creates a time-limited challenge. Conditions are fixed types, never free text (D-68). */
export function ChallengeForm({ action }: ChallengeFormProps) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const errors = state.fieldErrors ?? {};
  const values = state.values ?? {};

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <FormMessage state={state} />
      <TextField id="title" name="title" label="Título" required maxLength={80} defaultValue={values.title} error={errors.title?.[0]} />
      <div className="grid gap-2">
        <Label htmlFor="description">Descrição</Label>
        <Textarea
          id="description"
          name="description"
          rows={3}
          required
          maxLength={400}
          defaultValue={values.description}
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={errors.description ? "description-error" : undefined}
        />
        {errors.description ? (
          <p id="description-error" className="text-sm text-destructive">
            {errors.description[0]}
          </p>
        ) : null}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="condition">Condição (conta apenas fatos verificados no período)</Label>
        <select
          id="condition"
          name="condition"
          required
          defaultValue={values.condition ?? CONDITION_KINDS[0]}
          aria-invalid={errors.condition ? true : undefined}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          {CONDITION_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {CONDITION_LABEL[kind]}
            </option>
          ))}
        </select>
        {errors.condition ? <p className="text-sm text-destructive">{errors.condition[0]}</p> : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="target" name="target" label="Meta (1 a 100)" type="number" inputMode="numeric" min={1} max={100} required defaultValue={values.target} error={errors.target?.[0]} />
        <TextField id="rewardXp" name="rewardXp" label="Bônus de XP (1 a 100)" type="number" inputMode="numeric" min={1} max={100} required defaultValue={values.rewardXp} error={errors.rewardXp?.[0]} />
        <TextField id="startsAt" name="startsAt" label="Início (horário de Brasília)" type="datetime-local" required defaultValue={values.startsAt} error={errors.startsAt?.[0]} />
        <TextField id="endsAt" name="endsAt" label="Fim (horário de Brasília)" type="datetime-local" required defaultValue={values.endsAt} error={errors.endsAt?.[0]} hint="No máximo 180 dias depois do início." />
      </div>
      <Button type="submit" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? "Criando…" : "Criar desafio"}
      </Button>
    </form>
  );
}
