"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { SelectField, toOptions } from "@/components/form/select-field";
import { TextField } from "@/components/form/text-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AVAILABILITIES, AVAILABILITY_LABELS, WORK_MODE_LABELS, WORK_MODES } from "@/features/identity/constants";
import { idleState, type ActionState } from "@/features/identity/types";
import { TEAM_DESCRIPTION_MIN } from "../schemas";

export type TeamProfileValues = {
  description: string;
  specialties: string;
  availability: string;
  workMode: string;
  location: string;
  isPublic: boolean;
};

type Props = {
  /** A Server Action already bound to the team id. */
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  initial: TeamProfileValues;
};

/** The public profile of a team. Only the leadership sees this form; the database enforces it too. */
export function TeamProfileForm({ action, initial }: Props) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const errors = state.fieldErrors ?? {};
  const v = state.values;

  return (
    <form action={formAction} className="grid gap-6" noValidate aria-labelledby="perfil-publico">
      <div className="grid gap-1">
        <h3 id="perfil-publico" className="text-xl font-semibold">
          Perfil público da equipe
        </h3>
        <p className="text-sm text-muted-foreground">
          Enquanto não for publicado, a equipe continua privada. Para publicar, escreva uma descrição de pelo menos{" "}
          {TEAM_DESCRIPTION_MIN} caracteres. Tudo aqui é informado por você e não é verificado pela Nova.
        </p>
      </div>

      <FormMessage state={state} />

      <div className="grid gap-2">
        <Label htmlFor="description">Descrição</Label>
        <Textarea
          id="description"
          name="description"
          rows={5}
          maxLength={500}
          defaultValue={v?.description ?? initial.description}
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={errors.description ? "description-error" : undefined}
        />
        {errors.description ? (
          <p id="description-error" className="text-sm text-destructive">
            {errors.description[0]}
          </p>
        ) : null}
      </div>

      <TextField
        id="specialties"
        name="specialties"
        label="Especialidades"
        placeholder="Front-end, Acessibilidade"
        hint="Separe por vírgula. No máximo 8."
        defaultValue={v?.specialties ?? initial.specialties}
        error={errors.specialties?.[0]}
      />
      <div className="grid gap-6 sm:grid-cols-2">
        <SelectField id="availability" label="Disponibilidade" options={toOptions(AVAILABILITIES, AVAILABILITY_LABELS)} defaultValue={v?.availability ?? initial.availability} error={errors.availability?.[0]} />
        <SelectField id="workMode" label="Modalidade de atendimento" options={toOptions(WORK_MODES, WORK_MODE_LABELS)} defaultValue={v?.workMode ?? initial.workMode} error={errors.workMode?.[0]} />
      </div>
      <TextField id="location" name="location" label="Localização" placeholder="Salvador, BA" maxLength={80} defaultValue={v?.location ?? initial.location} error={errors.location?.[0]} />

      <div className="flex items-start gap-3 panel p-4">
        <Checkbox
          id="isPublic"
          name="isPublic"
          defaultChecked={v ? v.isPublic === "on" : initial.isPublic}
          className="mt-0.5"
          aria-describedby="isPublic-hint"
        />
        <div className="grid gap-1">
          <Label htmlFor="isPublic">Equipe pública</Label>
          <p id="isPublic-hint" className="text-sm text-muted-foreground">
            Quando ativado, qualquer pessoa com o link vê o nome, a descrição, as tecnologias e o número de integrantes. Os integrantes só aparecem se cada um escolher. Convites, propostas e dados financeiros nunca são públicos.
          </p>
        </div>
      </div>

      <Button type="submit" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? "Salvando…" : "Salvar perfil da equipe"}
      </Button>
    </form>
  );
}
