import { z } from "zod";
import {
  ACCOUNT_ROLES,
  AVAILABILITIES,
  COMPANY_SIZES,
  EXPERIENCE_LEVELS,
  MAX_LANGUAGES,
  WORK_MODES,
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

const GITHUB_USER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;

/**
 * Accepts "user", "@user", "github.com/user" or "https://github.com/user" and returns the
 * canonical address, or null when empty. Anything else (other hosts, repository paths) is refused.
 */
export function normalizeGithubUrl(input: string): string | null | undefined {
  const value = input.trim().replace(/\/+$/, "");
  if (value === "") return null;
  const user = value.replace(/^(?:https:\/\/)?(?:www\.)?github\.com\//i, "").replace(/^@/, "");
  return GITHUB_USER.test(user) ? `https://github.com/${user}` : undefined;
}

const LINKEDIN_SLUG = /^[A-Za-z0-9%_-]{3,100}$/;

/** Accepts "slug", "linkedin.com/in/slug" or the full address and returns the canonical one; undefined when invalid. */
export function normalizeLinkedinUrl(input: string): string | null | undefined {
  const value = input.trim().replace(/\/+$/, "");
  if (value === "") return null;
  const slug = value.replace(/^(?:https?:\/\/)?(?:www\.|[a-z]{2}\.)?linkedin\.com\/in\//i, "");
  return LINKEDIN_SLUG.test(slug) ? `https://www.linkedin.com/in/${slug}` : undefined;
}

/** Accepts "slug", "linkedin.com/company/slug" or the full address; returns the canonical company page, null when empty, undefined when invalid. */
export function normalizeLinkedinCompanyUrl(input: string): string | null | undefined {
  const value = input.trim().replace(/\/+$/, "");
  if (value === "") return null;
  const slug = value.replace(/^(?:https?:\/\/)?(?:www\.|[a-z]{2}\.)?linkedin\.com\/company\//i, "");
  return LINKEDIN_SLUG.test(slug) ? `https://www.linkedin.com/company/${slug}` : undefined;
}

/** Accepts an http(s) address, adding https:// when the scheme is missing; undefined when invalid. */
export function normalizeWebsiteUrl(input: string): string | null | undefined {
  const value = input.trim();
  if (value === "") return null;
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(candidate);
    const ok = (url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".") && !/\s/.test(candidate);
    return ok && candidate.length <= 200 ? candidate : undefined;
  } catch {
    return undefined;
  }
}

export const optionalText = (max: number, label: string, min = 2) =>
  z
    .string()
    .optional()
    .default("")
    .transform((value) => value.trim())
    .refine((value) => value === "" || (value.length >= min && value.length <= max), `${label}: use de ${min} a ${max} caracteres.`)
    .transform((value) => (value === "" ? null : value));

/** A comma separated list: trimmed, without repeats, at most `maxItems` items of `maxLength` characters; null when empty. */
export const commaList = (maxItems: number, maxLength: number, label: string) =>
  z
    .string()
    .optional()
    .default("")
    .transform((value) => [...new Set(value.split(",").map((item) => item.trim()).filter(Boolean))])
    .refine((list) => list.length <= maxItems, `Informe no máximo ${maxItems} ${label}.`)
    .refine((list) => list.every((item) => item.length <= maxLength), `Cada item deve ter no máximo ${maxLength} caracteres.`)
    .transform((list) => (list.length === 0 ? null : list));

export const optionalChoice = <T extends readonly [string, ...string[]]>(values: T, message: string) =>
  z
    .string()
    .optional()
    .default("")
    .refine((value) => value === "" || (values as readonly string[]).includes(value), message)
    .transform((value) => (value === "" ? null : (value as T[number])));

/** Optional professional fields of a developer profile. Empty means "not informed". */
export const professionalSchema = z.object({
  headline: optionalText(80, "Título profissional"),
  specialty: optionalText(60, "Especialidade"),
  experienceLevel: optionalChoice(EXPERIENCE_LEVELS, "Escolha um nível da lista."),
  location: optionalText(80, "Localização"),
  languages: commaList(MAX_LANGUAGES, 30, "idiomas"),
  availability: optionalChoice(AVAILABILITIES, "Escolha uma opção da lista."),
  workMode: optionalChoice(WORK_MODES, "Escolha uma opção da lista."),
  linkedinUrl: z
    .string()
    .optional()
    .default("")
    .transform((value, ctx) => {
      const normalized = normalizeLinkedinUrl(value);
      if (normalized === undefined) {
        ctx.addIssue({ code: "custom", message: "Use o endereço do seu perfil, como linkedin.com/in/seu-nome." });
        return z.NEVER;
      }
      return normalized;
    }),
  websiteUrl: z
    .string()
    .optional()
    .default("")
    .transform((value, ctx) => {
      const normalized = normalizeWebsiteUrl(value);
      if (normalized === undefined) {
        ctx.addIssue({ code: "custom", message: "Use um endereço http ou https válido, como seusite.com.br." });
        return z.NEVER;
      }
      return normalized;
    }),
});

const optionalUrl = (normalize: (input: string) => string | null | undefined, message: string) =>
  z
    .string()
    .optional()
    .default("")
    .transform((value, ctx) => {
      const normalized = normalize(value);
      if (normalized === undefined) {
        ctx.addIssue({ code: "custom", message });
        return z.NEVER;
      }
      return normalized;
    });

const PHONE = /^\+?[0-9 ()-]{8,20}$/;

/** Optional company fields of a client profile. Empty means "not informed". */
export const companySchema = z.object({
  sector: optionalText(60, "Setor de atuação"),
  foundedYear: z
    .string()
    .optional()
    .default("")
    .transform((value) => value.trim())
    .refine((value) => value === "" || /^\d{4}$/.test(value), "Informe o ano com 4 dígitos.")
    .refine(
      (value) => value === "" || (Number(value) >= 1800 && Number(value) <= new Date().getFullYear()),
      "O ano deve estar entre 1800 e o ano atual.",
    )
    .transform((value) => (value === "" ? null : Number(value))),
  companySize: optionalChoice(COMPANY_SIZES, "Escolha uma faixa da lista."),
  location: optionalText(80, "Localização"),
  websiteUrl: optionalUrl(normalizeWebsiteUrl, "Use um endereço http ou https válido, como suaempresa.com.br."),
  linkedinUrl: optionalUrl(normalizeLinkedinCompanyUrl, "Use o endereço da página da empresa, como linkedin.com/company/sua-empresa."),
  contactEmail: z
    .string()
    .optional()
    .default("")
    .transform((value) => value.trim().toLowerCase())
    .refine((value) => value === "" || (value.length <= 254 && z.email().safeParse(value).success), "Informe um e-mail válido.")
    .transform((value) => (value === "" ? null : value)),
  contactPhone: z
    .string()
    .optional()
    .default("")
    .transform((value) => value.trim())
    .refine((value) => value === "" || PHONE.test(value), "Use de 8 a 20 caracteres: números, espaço, + ( ) e -.")
    .transform((value) => (value === "" ? null : value)),
  contactPublic: z.boolean().default(false),
});

export const profileSchema = z.object({
  displayName,
  bio: z
    .string()
    .trim()
    .max(500, "A bio deve ter no máximo 500 caracteres.")
    .transform((value) => (value === "" ? null : value)),
  isPublic: z.boolean(),
  githubUrl: z
    .string()
    .optional()
    .default("")
    .transform((value, ctx) => {
      const normalized = normalizeGithubUrl(value);
      if (normalized === undefined) {
        ctx.addIssue({ code: "custom", message: "Use o endereço do seu perfil, como github.com/seu-usuario." });
        return z.NEVER;
      }
      return normalized;
    }),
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
