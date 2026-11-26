import { z } from "zod";
import {
  ACCOUNT_ROLES,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "./constants";

const email = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Informe seu e-mail.")
  .max(254, "O e-mail é muito longo.")
  .pipe(z.email("Informe um e-mail válido."));

const newPassword = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`)
  .max(PASSWORD_MAX_LENGTH, `Use no máximo ${PASSWORD_MAX_LENGTH} caracteres.`);

const displayName = z
  .string()
  .trim()
  .min(2, "O nome deve ter pelo menos 2 caracteres.")
  .max(80, "O nome deve ter no máximo 80 caracteres.");

export const signUpSchema = z.object({
  displayName,
  email,
  password: newPassword,
  role: z.enum(ACCOUNT_ROLES, { error: "Escolha como você vai usar a Nova." }),
  ageDeclared: z.literal(true, {
    error: "Você precisa declarar ter 18 anos ou mais.",
  }),
  termsAccepted: z.literal(true, {
    error: "Você precisa aceitar os termos e a política de privacidade.",
  }),
});

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Informe sua senha.").max(256),
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({
    password: newPassword,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "As senhas não coincidem.",
  });

export const profileSchema = z.object({
  displayName,
  bio: z
    .string()
    .trim()
    .max(500, "A bio deve ter no máximo 500 caracteres.")
    .transform((value) => (value === "" ? null : value)),
  isPublic: z.boolean(),
});

export const profileIdSchema = z.uuid();

/** Flattens Zod issues into { field: [messages] } for form display. */
export function fieldErrorsFrom(error: z.ZodError): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    (result[key] ??= []).push(issue.message);
  }
  return result;
}
