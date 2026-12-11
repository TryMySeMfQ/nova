"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { SelectField } from "@/components/form/select-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { idleState, type ActionState } from "@/features/identity/types";

type Props = {
  /** A Server Action already bound to the kind and the target. */
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  projects: { id: string; title: string }[];
  /** Who is invited, for the accessible names. */
  targetName: string;
  idPrefix: string;
};

/** "Convidar para projeto": a company picks one of its published projects and may add a short message. */
export function InviteToProjectForm({ action, projects, targetName, idPrefix }: Props) {
  const [state, formAction, pending] = useActionState(action, idleState);

  if (projects.length === 0) {
    return <p className="text-sm text-muted-foreground">Publique um projeto para poder convidar.</p>;
  }
  return (
    <details className="rounded-lg border border-border px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium">
        Convidar para projeto<span className="sr-only">: {targetName}</span>
      </summary>
      <form action={formAction} className="mt-3 grid gap-3" noValidate>
        <SelectField
          id={`${idPrefix}-projectId`}
          name="projectId"
          label="Projeto"
          emptyLabel="Escolha um projeto"
          options={projects.map((project) => ({ value: project.id, label: project.title }))}
          defaultValue={state.values?.projectId ?? ""}
        />
        <div className="grid gap-2">
          <Label htmlFor={`${idPrefix}-message`}>Mensagem (opcional)</Label>
          <Textarea id={`${idPrefix}-message`} name="message" rows={3} maxLength={500} defaultValue={state.values?.message ?? ""} />
        </div>
        <FormMessage state={state} />
        <Button type="submit" size="sm" disabled={pending} aria-busy={pending} className="justify-self-start">
          {pending ? "Enviando…" : "Enviar convite"}
        </Button>
      </form>
    </details>
  );
}
