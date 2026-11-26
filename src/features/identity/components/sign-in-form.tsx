"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { TextField } from "@/components/form/text-field";
import { Button } from "@/components/ui/button";
import { signInAction } from "../actions";
import { idleState } from "../types";

export function SignInForm({ next }: { next?: string }) {
  const [state, formAction, pending] = useActionState(signInAction, idleState);
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="grid gap-6" noValidate>
      <FormMessage state={state} />
      {next ? <input type="hidden" name="next" value={next} /> : null}

      <TextField
        id="email"
        name="email"
        type="email"
        label="E-mail"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        error={errors.email?.[0]}
      />
      <TextField
        id="password"
        name="password"
        type="password"
        label="Senha"
        autoComplete="current-password"
        required
        error={errors.password?.[0]}
      />

      <Button type="submit" size="lg" disabled={pending} aria-busy={pending}>
        {pending ? "Entrando…" : "Entrar"}
      </Button>

      <div className="grid gap-2 text-sm text-muted-foreground">
        <Link
          href="/recuperar-senha"
          className="text-primary-text underline underline-offset-4"
        >
          Esqueci minha senha
        </Link>
        <p>
          Ainda não tem conta?{" "}
          <Link href="/cadastro" className="text-primary-text underline underline-offset-4">
            Criar conta
          </Link>
        </p>
      </div>
    </form>
  );
}
