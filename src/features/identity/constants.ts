/**
 * Version label stored with each terms acceptance. The legal text is still a
 * provisional placeholder pending legal review (see docs/specs/identity.md).
 */
export const TERMS_VERSION = "provisoria-2026-11-26";

export const ACCOUNT_ROLES = ["developer", "client"] as const;
export type AccountRole = (typeof ACCOUNT_ROLES)[number];

export const ROLE_LABELS: Record<AccountRole, string> = {
  developer: "Desenvolvedor",
  client: "Contratante",
};

export const PASSWORD_MIN_LENGTH = 10;
// bcrypt, used by Supabase Auth, only considers the first 72 bytes.
export const PASSWORD_MAX_LENGTH = 72;

export const EXPERIENCE_LEVELS = ["beginner", "junior", "mid", "senior"] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];
export const EXPERIENCE_LABELS: Record<ExperienceLevel, string> = {
  beginner: "Iniciante",
  junior: "Júnior",
  mid: "Pleno",
  senior: "Sênior",
};

export const AVAILABILITIES = ["available", "busy", "unavailable"] as const;
export type Availability = (typeof AVAILABILITIES)[number];
export const AVAILABILITY_LABELS: Record<Availability, string> = {
  available: "Disponível",
  busy: "Ocupado(a)",
  unavailable: "Indisponível",
};

export const WORK_MODES = ["remote", "hybrid", "onsite"] as const;
export type WorkMode = (typeof WORK_MODES)[number];
export const WORK_MODE_LABELS: Record<WorkMode, string> = {
  remote: "Remoto",
  hybrid: "Híbrido",
  onsite: "Presencial",
};

export const MAX_LANGUAGES = 8;

export const COMPANY_SIZES = ["1-10", "11-50", "51-200", "201-1000", "1000+"] as const;
export type CompanySize = (typeof COMPANY_SIZES)[number];
export const COMPANY_SIZE_LABELS: Record<CompanySize, string> = {
  "1-10": "1 a 10 pessoas",
  "11-50": "11 a 50 pessoas",
  "51-200": "51 a 200 pessoas",
  "201-1000": "201 a 1000 pessoas",
  "1000+": "Mais de 1000 pessoas",
};
