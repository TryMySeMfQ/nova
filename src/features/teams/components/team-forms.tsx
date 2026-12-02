"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { TextField } from "@/components/form/text-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { idleState, type ActionState } from "@/features/identity/types";

type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

export function CreateTeamForm({ action }: { action: FormAction }) {
  const [state, formAction, pending] = useActionState(action, idleState);
  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <FormMessage state={state} />
      <TextField
        id="name"
        name="name"
        label="Nome da equipe"
        required
        maxLength={60}
        defaultValue={state.values?.name}
        error={state.fieldErrors?.name?.[0]}
      />
      <Button type="submit" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? "Criando…" : "Criar equipe"}
      </Button>
    </form>
  );
}

export function InviteForm({ action }: { action: FormAction }) {
  const [state, formAction, pending] = useActionState(action, idleState);
  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <FormMessage state={state} />
      <TextField
        id="email"
        name="email"
        type="email"
        label="E-mail da pessoa convidada"
        required
        autoComplete="off"
        defaultValue={state.values?.email}
        hint="Ela precisa ter uma conta de desenvolvedor na Nova. O convite vale por 7 dias."
        error={state.fieldErrors?.email?.[0]}
      />
      <Button type="submit" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? "Enviando…" : "Convidar"}
      </Button>
    </form>
  );
}

type TeamOption = { id: string; name: string };

/** The leader proposes in the name of a team they lead. */
export function TeamProposalForm({ action, teams }: { action: FormAction; teams: TeamOption[] }) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const teamError = state.fieldErrors?.teamId?.[0];
  const messageError = state.fieldErrors?.message?.[0];
  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="teamId">Equipe</Label>
        <select
          id="teamId"
          name="teamId"
          required
          defaultValue={state.values?.teamId ?? teams[0]?.id}
          aria-invalid={teamError ? true : undefined}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
        {teamError ? <p className="text-sm text-destructive">{teamError}</p> : null}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="message">Proposta da equipe</Label>
        <Textarea
          id="message"
          name="message"
          rows={6}
          required
          maxLength={2000}
          defaultValue={state.values?.message}
          aria-invalid={messageError ? true : undefined}
          aria-describedby={messageError ? "message-error" : undefined}
        />
        {messageError ? (
          <p id="message-error" className="text-sm text-destructive">
            {messageError}
          </p>
        ) : null}
      </div>
      <Button type="submit" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? "Enviando…" : "Enviar proposta da equipe"}
      </Button>
    </form>
  );
}
