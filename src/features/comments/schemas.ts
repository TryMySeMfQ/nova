import { z } from "zod";

/** Plain text of 1 to `max` characters (comments and chat messages). */
export const bodySchema = (max: number) =>
  z
    .string()
    .trim()
    .min(1, "Escreva alguma coisa.")
    .max(max, `O texto deve ter no máximo ${max} caracteres.`);
