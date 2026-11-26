"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { TextField } from "@/components/form/text-field";
import { Button } from "@/components/ui/button";
import { updatePasswordAction } from "../actions";
import { PASSWORD_MIN_LENGTH } from "../constants";
import { idleState } from "../types";

export function ResetPasswordForm() {
  const [state, formAction, pending] = useActionState(updatePasswordAction, idleState);
  const errors = state.fieldErrors ?? {};

  if (state.status === "success") {
    return (
      <div className="grid gap-4">
        <FormMessage state={state} />
        <Button asChild className="justify-self-start">
          <Link href="/perfil">Ir para o meu perfil</Link>
        </Button>
      </div>
    );
  }

  return (
    <form action={formAction} className="grid gap-6" noValidate>
      <FormMessage state={state} />
      <TextField
        id="password"
        name="password"
        type="password"
        label="Nova senha"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        hint={`Pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`}
        error={errors.password?.[0]}
      />
      <TextField
        id="confirmPassword"
        name="confirmPassword"
        type="password"
        label="Confirme a nova senha"
        autoComplete="new-password"
        required
        error={errors.confirmPassword?.[0]}
      />
      <Button type="submit" size="lg" disabled={pending} aria-busy={pending}>
        {pending ? "Salvando…" : "Salvar nova senha"}
      </Button>
    </form>
  );
}
