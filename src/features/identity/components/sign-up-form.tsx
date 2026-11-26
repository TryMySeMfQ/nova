"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { TextField } from "@/components/form/text-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { signUpAction } from "../actions";
import { PASSWORD_MIN_LENGTH } from "../constants";
import { idleState } from "../types";

const ROLE_OPTIONS = [
  {
    value: "developer",
    title: "Sou desenvolvedor(a)",
    description:
      "Quero mostrar meu talento e criar meu perfil. Projetos, propostas e equipes chegam em breve.",
  },
  {
    value: "client",
    title: "Sou contratante",
    description:
      "Tenho uma ideia ou necessidade digital. A publicação de projetos chega em breve.",
  },
] as const;

export function SignUpForm() {
  const [state, formAction, pending] = useActionState(signUpAction, idleState);
  const errors = state.fieldErrors ?? {};

  if (state.status === "success") {
    return <FormMessage state={state} />;
  }

  return (
    <form action={formAction} className="grid gap-6" noValidate>
      <FormMessage state={state} />

      <TextField
        id="displayName"
        name="displayName"
        label="Nome de exibição"
        autoComplete="name"
        required
        maxLength={80}
        defaultValue={state.values?.displayName}
        error={errors.displayName?.[0]}
      />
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
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        hint={`Pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`}
        error={errors.password?.[0]}
      />

      <div className="grid gap-2">
        <span id="role-label" className="text-sm font-medium">
          Como você vai usar a Nova?
        </span>
        <RadioGroup
          name="role"
          required
          defaultValue={state.values?.role}
          aria-labelledby="role-label"
          aria-describedby={errors.role ? "role-error" : undefined}
          aria-invalid={errors.role ? true : undefined}
        >
          {ROLE_OPTIONS.map((option) => (
            <label
              key={option.value}
              htmlFor={`role-${option.value}`}
              className="flex cursor-pointer items-start gap-3 rounded-lg border border-input p-3 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"
            >
              <RadioGroupItem
                id={`role-${option.value}`}
                value={option.value}
                className="mt-1"
              />
              <span className="grid gap-1">
                <span className="text-sm font-medium">{option.title}</span>
                <span className="text-sm text-muted-foreground">
                  {option.description}
                </span>
              </span>
            </label>
          ))}
        </RadioGroup>
        {errors.role ? (
          <p id="role-error" className="text-sm text-destructive">
            {errors.role[0]}
          </p>
        ) : null}
      </div>

      <div className="grid gap-4">
        <div className="grid gap-1">
          <div className="flex items-start gap-3">
            <Checkbox
              id="ageDeclared"
              name="ageDeclared"
              required
              className="mt-0.5"
              aria-describedby={errors.ageDeclared ? "ageDeclared-error" : undefined}
              aria-invalid={errors.ageDeclared ? true : undefined}
            />
            <Label htmlFor="ageDeclared" className="leading-snug">
              Declaro ter 18 anos ou mais.
            </Label>
          </div>
          {errors.ageDeclared ? (
            <p id="ageDeclared-error" className="text-sm text-destructive">
              {errors.ageDeclared[0]}
            </p>
          ) : null}
        </div>

        <div className="grid gap-1">
          <div className="flex items-start gap-3">
            <Checkbox
              id="termsAccepted"
              name="termsAccepted"
              required
              className="mt-0.5"
              aria-describedby={errors.termsAccepted ? "termsAccepted-error" : undefined}
              aria-invalid={errors.termsAccepted ? true : undefined}
            />
            <Label htmlFor="termsAccepted" className="block leading-snug font-normal">
              Li e aceito os{" "}
              <Link
                href="/termos"
                target="_blank"
                className="text-primary-text underline underline-offset-4"
              >
                Termos de uso
              </Link>{" "}
              e a{" "}
              <Link
                href="/privacidade"
                target="_blank"
                className="text-primary-text underline underline-offset-4"
              >
                Política de privacidade
              </Link>{" "}
              (versões provisórias, abrem em nova aba).
            </Label>
          </div>
          {errors.termsAccepted ? (
            <p id="termsAccepted-error" className="text-sm text-destructive">
              {errors.termsAccepted[0]}
            </p>
          ) : null}
        </div>
      </div>

      <Button type="submit" size="lg" disabled={pending} aria-busy={pending}>
        {pending ? "Criando conta…" : "Criar conta"}
      </Button>

      <p className="text-sm text-muted-foreground">
        Já tem conta?{" "}
        <Link href="/entrar" className="text-primary-text underline underline-offset-4">
          Entrar
        </Link>
      </p>
    </form>
  );
}
