import { z } from "zod";
import { AVAILABILITIES, WORK_MODES } from "@/features/identity/constants";
import { commaList, optionalChoice, optionalText } from "@/features/identity/schemas";
import { profileSkillsSchema } from "@/features/skills/schemas";

export const createTeamSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "O nome deve ter pelo menos 3 caracteres.")
    .max(60, "O nome deve ter no máximo 60 caracteres."),
});

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido.")),
});

export const TEAM_DESCRIPTION_MIN = 20;
export const MAX_TEAM_SPECIALTIES = 8;

/**
 * The public profile of a team, edited by the leadership. A description is what makes a team publishable
 * (the database enforces it too); everything else is optional.
 */
export const teamProfileSchema = z
  .object({
    description: optionalText(500, "Descrição", TEAM_DESCRIPTION_MIN),
    specialties: commaList(MAX_TEAM_SPECIALTIES, 30, "especialidades"),
    availability: optionalChoice(AVAILABILITIES, "Escolha uma opção da lista."),
    workMode: optionalChoice(WORK_MODES, "Escolha uma opção da lista."),
    location: optionalText(80, "Localização"),
    isPublic: z.boolean(),
  })
  .refine((data) => !data.isPublic || data.description !== null, {
    path: ["description"],
    message: `Para publicar, escreva uma descrição de pelo menos ${TEAM_DESCRIPTION_MIN} caracteres.`,
  });

/** The technologies of a team: ids from the skills catalog (D-73), at most 15 like a developer profile (D-76). */
export const teamSkillsSchema = profileSkillsSchema;
