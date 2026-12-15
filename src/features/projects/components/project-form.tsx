"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { SelectField, toOptions } from "@/components/form/select-field";
import { TextField } from "@/components/form/text-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EXPERIENCE_LABELS, EXPERIENCE_LEVELS, type ExperienceLevel } from "@/features/identity/constants";
import { idleState, type ActionState } from "@/features/identity/types";

export type ProjectFormValues = {
  title: string;
  description: string;
  min: string;
  max: string;
  paymentNote: string;
  slots: string;
  modality: "individual" | "team";
  deadline: string;
  difficulty: ExperienceLevel | "";
};

const EMPTY: ProjectFormValues = {
  title: "",
  description: "",
  min: "",
  max: "",
  paymentNote: "",
  slots: "1",
  modality: "individual",
  deadline: "",
  difficulty: "",
};

type ProjectFormProps = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  initial?: ProjectFormValues;
  submitLabel: string;
  cancelHref: string;
  /** Modality can only change before the project is published. */
  canChooseModality?: boolean;
};

export function ProjectForm({ action, initial = EMPTY, submitLabel, cancelHref, canChooseModality = true }: ProjectFormProps) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const errors = state.fieldErrors ?? {};
  const values = { ...initial, ...state.values };

  return (
    <form action={formAction} className="grid gap-6" noValidate>
      <FormMessage state={state} />

      <TextField
        id="title"
        name="title"
        label="Título do projeto"
        required
        maxLength={120}
        defaultValue={values.title}
        error={errors.title?.[0]}
      />

      <div className="grid gap-2">
        <Label htmlFor="description">Descrição</Label>
        <Textarea
          id="description"
          name="description"
          rows={8}
          required
          maxLength={5000}
          defaultValue={values.description}
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={["description-hint", errors.description ? "description-error" : null].filter(Boolean).join(" ")}
        />
        <p id="description-hint" className="text-sm text-muted-foreground">
          Explique o que precisa ser feito, o resultado esperado e o prazo desejado. Texto simples.
        </p>
        {errors.description ? (
          <p id="description-error" className="text-sm text-destructive">
            {errors.description[0]}
          </p>
        ) : null}
      </div>

      {canChooseModality ? (
        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium">Quem pode propor</legend>
          {(
            [
              ["individual", "Pessoa desenvolvedora", "Recebe propostas de desenvolvedores individuais."],
              ["team", "Equipe", "Recebe propostas de equipes de desenvolvedores, enviadas pela liderança."],
            ] as const
          ).map(([value, label, hint]) => (
            <label key={value} className="flex items-start gap-3 rounded-lg border border-border p-3">
              <input
                type="radio"
                name="modality"
                value={value}
                defaultChecked={(values.modality ?? "individual") === value}
                className="mt-1 size-4 accent-primary"
              />
              <span className="grid gap-0.5">
                <span className="font-medium">{label}</span>
                <span className="text-sm text-muted-foreground">{hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
      ) : null}

      <fieldset className="grid gap-4">
        <legend className="text-sm font-medium">Remuneração (R$)</legend>
        <p className="text-sm text-muted-foreground">
          Todo projeto na Nova é remunerado. Informe a faixa que você pretende pagar. A Nova não processa pagamentos:
          o acordo financeiro é feito entre as partes.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="min"
            name="min"
            label="Valor mínimo"
            inputMode="decimal"
            placeholder="1500,00"
            required
            defaultValue={values.min}
            error={errors.min?.[0]}
          />
          <TextField
            id="max"
            name="max"
            label="Valor máximo"
            inputMode="decimal"
            placeholder="3000,00"
            required
            defaultValue={values.max}
            error={errors.max?.[0]}
          />
        </div>
        <TextField
          id="paymentNote"
          name="paymentNote"
          label="Observação sobre o pagamento (opcional)"
          maxLength={300}
          defaultValue={values.paymentNote}
          hint="Por exemplo: pago em duas parcelas."
          error={errors.paymentNote?.[0]}
        />
      </fieldset>

      <TextField
        id="slots"
        name="slots"
        type="number"
        label="Número de vagas"
        min={1}
        max={10}
        step={1}
        required
        defaultValue={values.slots}
        hint="De 1 a 10 pessoas. Receber mais propostas do que vagas é normal."
        error={errors.slots?.[0]}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="deadline"
          name="deadline"
          type="date"
          label="Prazo (opcional)"
          defaultValue={values.deadline}
          error={errors.deadline?.[0]}
        />
        <SelectField
          id="difficulty"
          label="Nível desejado (opcional)"
          emptyLabel="Qualquer"
          options={toOptions(EXPERIENCE_LEVELS, EXPERIENCE_LABELS)}
          defaultValue={values.difficulty}
          error={errors.difficulty?.[0]}
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? "Salvando…" : submitLabel}
        </Button>
        <Button asChild variant="ghost">
          <Link href={cancelHref}>Cancelar</Link>
        </Button>
      </div>
    </form>
  );
}
