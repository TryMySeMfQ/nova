"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { TextField } from "@/components/form/text-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { idleState, type ActionState } from "@/features/identity/types";

type GrantStaffFormProps = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
};

export function GrantStaffForm({ action }: GrantStaffFormProps) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <FormMessage state={state} />
      <TextField
        id="email"
        name="email"
        type="email"
        label="E-mail da pessoa"
        required
        defaultValue={state.values?.email}
        hint="A pessoa precisa já ter criado uma conta na Nova."
        error={errors.email?.[0]}
      />
      <div className="grid gap-2">
        <Label htmlFor="role">Papel</Label>
        <select
          id="role"
          name="role"
          defaultValue="moderator"
          aria-invalid={errors.role ? true : undefined}
          className="h-9 w-full rounded-lg border border-input bg-input/30 px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <option value="moderator">Moderador (revisa projetos)</option>
          <option value="administrator">Administrador (também gerencia a equipe)</option>
        </select>
        {errors.role ? <p className="text-sm text-destructive">{errors.role[0]}</p> : null}
      </div>
      <Button type="submit" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? "Concedendo…" : "Conceder acesso"}
      </Button>
    </form>
  );
}
