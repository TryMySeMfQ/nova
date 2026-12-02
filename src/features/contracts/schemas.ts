import { z } from "zod";

export const cancelContractSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, "Explique o motivo com pelo menos 10 caracteres.")
    .max(1000, "O motivo deve ter no máximo 1000 caracteres."),
});
