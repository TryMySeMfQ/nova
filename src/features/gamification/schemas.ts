import { z } from "zod";
import { CONDITION_KINDS } from "./constants";

// <input type="datetime-local"> sends "YYYY-MM-DDTHH:mm" with no zone; it is Brazil time.
const brazilDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Informe data e hora.")
  .transform((value) => new Date(`${value}:00-03:00`))
  .refine((date) => !Number.isNaN(date.getTime()), "Data inválida.");

export const challengeSchema = z
  .object({
    title: z.string().trim().min(3, "O título deve ter pelo menos 3 caracteres.").max(80, "O título deve ter no máximo 80 caracteres."),
    description: z
      .string()
      .trim()
      .min(10, "A descrição deve ter pelo menos 10 caracteres.")
      .max(400, "A descrição deve ter no máximo 400 caracteres."),
    condition: z.enum(CONDITION_KINDS, "Escolha uma condição."),
    target: z.coerce.number().int("Use um número inteiro.").min(1, "A meta mínima é 1.").max(100, "A meta máxima é 100."),
    rewardXp: z.coerce.number().int("Use um número inteiro.").min(1, "O bônus mínimo é 1 XP.").max(100, "O bônus máximo é 100 XP."),
    startsAt: brazilDateTime,
    endsAt: brazilDateTime,
  })
  .superRefine((value, ctx) => {
    // Object-level checks also run when a field already failed, so guard against missing dates.
    if (!(value.startsAt instanceof Date) || !(value.endsAt instanceof Date)) return;
    const span = value.endsAt.getTime() - value.startsAt.getTime();
    if (span <= 0) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "O fim deve ser depois do início." });
    else if (span > 180 * 24 * 3600 * 1000) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "Um desafio pode durar no máximo 180 dias." });
    }
  });

export const reasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, "Explique o motivo com pelo menos 10 caracteres.")
    .max(500, "O motivo deve ter no máximo 500 caracteres."),
});
