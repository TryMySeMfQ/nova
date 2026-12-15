import { z } from "zod";
import { MAX_PROFILE_SKILLS, MAX_PROJECT_SKILLS } from "./constants";

/** The set of tags a developer wants on their profile: ids from the skills catalog (D-73). */
export const profileSkillsSchema = z
  .object({
    skillIds: z
      .array(z.uuid("Habilidade inválida."))
      .max(MAX_PROFILE_SKILLS, `Escolha no máximo ${MAX_PROFILE_SKILLS} habilidades.`),
  })
  .refine((data) => new Set(data.skillIds).size === data.skillIds.length, {
    path: ["skillIds"],
    message: "Há habilidades repetidas.",
  });

/** The set of technology tags a project owner wants on it (D-108): ids from the skills catalog. */
export const projectSkillsSchema = z
  .object({
    skillIds: z
      .array(z.uuid("Tecnologia inválida."))
      .max(MAX_PROJECT_SKILLS, `Escolha no máximo ${MAX_PROJECT_SKILLS} tecnologias.`),
  })
  .refine((data) => new Set(data.skillIds).size === data.skillIds.length, {
    path: ["skillIds"],
    message: "Há tecnologias repetidas.",
  });
