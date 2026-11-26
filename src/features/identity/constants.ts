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
