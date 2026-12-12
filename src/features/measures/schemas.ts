import { z } from "zod";

export const MEASURE_TYPES = [
  "orientacao",
  "advertencia",
  "restricao_temporaria",
  "suspensao_temporaria",
  "encaminhamento_administrador",
] as const;
export type MeasureType = (typeof MEASURE_TYPES)[number];

export const MEASURE_TYPE_LABEL: Record<MeasureType, string> = {
  orientacao: "Orientação",
  advertencia: "Advertência",
  restricao_temporaria: "Restrição temporária",
  suspensao_temporaria: "Suspensão temporária",
  encaminhamento_administrador: "Encaminhamento ao administrador",
};

/** Restringir ou suspender a conta só administrador aplica; o resto, qualquer staff com 2FA. */
export const ADMIN_ONLY_MEASURES: readonly MeasureType[] = ["restricao_temporaria", "suspensao_temporaria"];

/** Medidas que sempre precisam de um prazo de término. */
export const MEASURES_REQUIRING_EXPIRY: readonly MeasureType[] = ["restricao_temporaria", "suspensao_temporaria"];

export const applyMeasureSchema = z
  .object({
    measure: z.enum(MEASURE_TYPES, { error: "Escolha a medida." }),
    justification: z
      .string()
      .trim()
      .min(10, "A justificativa deve ter pelo menos 10 caracteres.")
      .max(1000, "A justificativa deve ter no máximo 1000 caracteres."),
    evidence: z
      .string()
      .trim()
      .max(1000, "As evidências devem ter no máximo 1000 caracteres.")
      .transform((value) => (value === "" ? null : value)),
    expiresAt: z
      .string()
      .trim()
      .transform((value) => (value === "" ? null : value)),
  })
  .refine((value) => !MEASURES_REQUIRING_EXPIRY.includes(value.measure) || value.expiresAt !== null, {
    message: "Restrição ou suspensão temporária precisa de uma data de término.",
    path: ["expiresAt"],
  });

export const appealMeasureSchema = z.object({
  text: z
    .string()
    .trim()
    .min(10, "A contestação deve ter pelo menos 10 caracteres.")
    .max(1000, "A contestação deve ter no máximo 1000 caracteres."),
});
