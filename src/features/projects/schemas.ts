import { z } from "zod";
import { EXPERIENCE_LEVELS } from "@/features/identity/constants";
import { parseBrlToCents } from "./money";

const money = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `Informe o ${label}.`)
    .transform((value, ctx) => {
      const cents = parseBrlToCents(value);
      if (cents === null) {
        ctx.addIssue({ code: "custom", message: "Informe um valor válido, como 1500 ou 1.500,00." });
        return z.NEVER;
      }
      return cents;
    })
    .pipe(
      z
        .number()
        .min(100, "O valor mínimo é R$ 1,00.")
        .max(1_000_000_000, "O valor informado é alto demais."),
    );

export const projectSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(5, "O título deve ter pelo menos 5 caracteres.")
      .max(120, "O título deve ter no máximo 120 caracteres."),
    description: z
      .string()
      .trim()
      .min(20, "Descreva o projeto com pelo menos 20 caracteres.")
      .max(5000, "A descrição deve ter no máximo 5000 caracteres."),
    min: money("valor mínimo"),
    max: money("valor máximo"),
    paymentNote: z
      .string()
      .trim()
      .max(300, "A observação deve ter no máximo 300 caracteres.")
      .transform((value) => (value === "" ? null : value)),
    modality: z.enum(["individual", "team"]).optional(),
    slots: z.coerce
      .number({ error: "Informe o número de vagas." })
      .int("Use um número inteiro.")
      .min(1, "O projeto precisa de pelo menos 1 vaga.")
      .max(10, "O máximo é 10 vagas."),
    // D-108: both optional. An empty value clears the field.
    deadline: z
      .string()
      .trim()
      .refine((value) => value === "" || /^\d{4}-\d{2}-\d{2}$/.test(value), "Informe uma data válida.")
      .transform((value) => (value === "" ? null : value)),
    difficulty: z
      .enum(["", ...EXPERIENCE_LEVELS])
      .transform((value) => (value === "" ? null : value)),
  })
  .refine((data) => data.max >= data.min, {
    path: ["max"],
    message: "O valor máximo deve ser maior ou igual ao mínimo.",
  });

export const proposalSchema = z.object({
  message: z
    .string()
    .trim()
    .min(20, "Escreva pelo menos 20 caracteres para o contratante entender sua proposta.")
    .max(2000, "A mensagem deve ter no máximo 2000 caracteres."),
});

export const reviewSchema = z
  .object({
    decision: z.enum(["approve", "reject"], { error: "Escolha aprovar ou rejeitar." }),
    note: z.string().trim().max(1000, "O motivo deve ter no máximo 1000 caracteres."),
  })
  .refine((data) => data.decision === "approve" || data.note.length >= 10, {
    path: ["note"],
    message: "Explique o motivo da rejeição com pelo menos 10 caracteres.",
  });

export const grantStaffSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido.")),
  role: z.enum(["moderator", "administrator"], { error: "Escolha o papel." }),
});

export const uuidSchema = z.uuid();
