"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { TextField } from "@/components/form/text-field";
import { Button } from "@/components/ui/button";
import { requestPasswordResetAction } from "../actions";
import { idleState } from "../types";

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(
    requestPasswordResetAction,
    idleState,
  );
  const errors = state.fieldErrors ?? {};

  if (state.status === "success") {
    return <FormMessage state={state} />;
  }

  return (
    <form action={formAction} className="grid gap-6" noValidate>
      <FormMessage state={state} />
      <TextField
        id="email"
        name="email"
        type="email"
        label="E-mail da conta"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        error={errors.email?.[0]}
      />
      <Button type="submit" size="lg" disabled={pending} aria-busy={pending}>
        {pending ? "Enviando…" : "Enviar link de recuperação"}
      </Button>
      <p className="text-sm text-muted-foreground">
        <Link href="/entrar" className="text-primary-text underline underline-offset-4">
          Voltar para entrar
        </Link>
      </p>
    </form>
  );
}
