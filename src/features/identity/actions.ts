"use server";

import { redirect } from "next/navigation";
import type { z } from "zod";
import { getSiteUrl } from "@/lib/env/public";
import { createClient } from "@/lib/supabase/server";
import { TERMS_VERSION, type AccountRole } from "./constants";
import { safeNext } from "./safe-redirect";
import {
  fieldErrorsFrom,
  companySchema,
  forgotPasswordSchema,
  professionalSchema,
  profileSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "./schemas";
import { getSessionUser } from "./server/session";
import type { ActionState } from "./types";

const GENERIC_ERROR =
  "Não foi possível concluir agora. Tente novamente em instantes.";
const RATE_LIMIT_ERROR =
  "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente de novo.";

type AuthErrorLike = { code?: string; status?: number; message?: string } | null;

function isRateLimited(error: AuthErrorLike): boolean {
  return (
    error?.status === 429 ||
    error?.code === "over_request_rate_limit" ||
    error?.code === "over_email_send_rate_limit"
  );
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

const PROFESSIONAL_FIELDS = [
  "headline",
  "specialty",
  "experienceLevel",
  "location",
  "languages",
  "availability",
  "workMode",
  "linkedinUrl",
  "websiteUrl",
] as const;

function professionalColumns(data: z.infer<typeof professionalSchema>) {
  return {
    headline: data.headline,
    specialty: data.specialty,
    experience_level: data.experienceLevel,
    location: data.location,
    languages: data.languages,
    availability: data.availability,
    work_mode: data.workMode,
    linkedin_url: data.linkedinUrl,
    website_url: data.websiteUrl,
  };
}

const COMPANY_FIELDS = [
  "sector",
  "foundedYear",
  "companySize",
  "location",
  "websiteUrl",
  "linkedinUrl",
  "contactEmail",
  "contactPhone",
] as const;

type RolePart = {
  /** Raw values to repopulate the form. */
  values: Record<string, string>;
  errors: Record<string, string[]> | null;
  /** Extra columns for the profile update. */
  columns: Record<string, unknown>;
  /** Business contact, written through its own function. Companies only. */
  contact?: { email: string | null; phone: string | null; isPublic: boolean };
};

/** Validates the optional fields that belong to the account role: professional for developers, company for clients. */
function readRolePart(role: AccountRole, formData: FormData): RolePart {
  if (role === "developer") {
    const values = Object.fromEntries(PROFESSIONAL_FIELDS.map((key) => [key, text(formData, key)]));
    const result = professionalSchema.safeParse(values);
    return {
      values,
      errors: result.success ? null : fieldErrorsFrom(result.error),
      columns: result.success ? professionalColumns(result.data) : {},
    };
  }
  const fields = Object.fromEntries(COMPANY_FIELDS.map((key) => [key, text(formData, key)]));
  const contactPublic = checked(formData, "contactPublic");
  const values = { ...fields, contactPublic: contactPublic ? "on" : "" };
  const result = companySchema.safeParse({ ...fields, contactPublic });
  if (!result.success) return { values, errors: fieldErrorsFrom(result.error), columns: {} };
  const { data } = result;
  return {
    values,
    errors: null,
    columns: {
      sector: data.sector,
      founded_year: data.foundedYear,
      company_size: data.companySize,
      location: data.location,
      website_url: data.websiteUrl,
      linkedin_url: data.linkedinUrl,
    },
    contact: { email: data.contactEmail, phone: data.contactPhone, isPublic: data.contactPublic },
  };
}

function checked(formData: FormData, key: string): boolean {
  return formData.get(key) === "on";
}

/* ----------------------------- Sign up ----------------------------------- */

export async function signUpAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const raw = {
    displayName: text(formData, "displayName"),
    email: text(formData, "email"),
    password: text(formData, "password"),
    role: text(formData, "role"),
    ageDeclared: checked(formData, "ageDeclared"),
    termsAccepted: checked(formData, "termsAccepted"),
  };
  const values = {
    displayName: raw.displayName,
    email: raw.email,
    role: raw.role,
  };

  const parsed = signUpSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: fieldErrorsFrom(parsed.error),
      values,
    };
  }

  const { displayName, email, password, role } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${getSiteUrl()}/auth/confirm?next=${encodeURIComponent("/perfil")}`,
      // Read by the handle_new_user database trigger, which re-validates it.
      data: {
        role,
        display_name: displayName,
        age_declared: true,
        terms_version: TERMS_VERSION,
      },
    },
  });

  if (error) {
    if (isRateLimited(error)) return { status: "error", message: RATE_LIMIT_ERROR, values };
    if (error.code === "weak_password") {
      return {
        status: "error",
        message: "Essa senha é fraca ou muito comum. Escolha outra.",
        fieldErrors: { password: ["Escolha uma senha mais forte."] },
        values,
      };
    }
    return { status: "error", message: GENERIC_ERROR, values };
  }

  // Same answer whether or not the e-mail already had an account, so the form
  // cannot be used to discover registered addresses.
  return {
    status: "success",
    message:
      "Enviamos um link de confirmação para o seu e-mail. Abra a mensagem e clique no link para ativar a conta. Confira também a caixa de spam.",
  };
}

/* ----------------------------- Sign in ----------------------------------- */

export async function signInAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const raw = { email: text(formData, "email"), password: text(formData, "password") };
  const values = { email: raw.email };

  const parsed = signInSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: fieldErrorsFrom(parsed.error),
      values,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    if (isRateLimited(error)) return { status: "error", message: RATE_LIMIT_ERROR, values };
    if (error.code === "email_not_confirmed") {
      return {
        status: "error",
        message: "Confirme seu e-mail antes de entrar. Procure o link que enviamos no cadastro.",
        values,
      };
    }
    // One message for unknown e-mail and wrong password.
    return { status: "error", message: "E-mail ou senha incorretos.", values };
  }

  redirect(safeNext(text(formData, "next")));
}

/* ----------------------------- Sign out ---------------------------------- */

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

/* ------------------------ Password recovery ------------------------------ */

export async function requestPasswordResetAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const raw = { email: text(formData, "email") };
  const values = { email: raw.email };

  const parsed = forgotPasswordSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: fieldErrorsFrom(parsed.error),
      values,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${getSiteUrl()}/auth/confirm?next=${encodeURIComponent("/redefinir-senha")}`,
  });

  if (error && isRateLimited(error)) {
    return { status: "error", message: RATE_LIMIT_ERROR, values };
  }

  // Always the same answer: never reveal whether the address is registered.
  return {
    status: "success",
    message:
      "Se esse e-mail tiver uma conta, enviamos um link para redefinir a senha. Confira também a caixa de spam.",
  };
}

export async function updatePasswordAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user) {
    return {
      status: "error",
      message: "Seu link expirou ou já foi usado. Peça um novo link de recuperação.",
    };
  }

  const parsed = resetPasswordSchema.safeParse({
    password: text(formData, "password"),
    confirmPassword: text(formData, "confirmPassword"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") {
      return {
        status: "error",
        message: "A nova senha precisa ser diferente da atual.",
        fieldErrors: { password: ["Escolha uma senha diferente da atual."] },
      };
    }
    if (error.code === "weak_password") {
      return {
        status: "error",
        message: "Essa senha é fraca ou muito comum. Escolha outra.",
        fieldErrors: { password: ["Escolha uma senha mais forte."] },
      };
    }
    return { status: "error", message: GENERIC_ERROR };
  }

  return { status: "success", message: "Senha atualizada com sucesso." };
}

/* ------------------------------- Profile --------------------------------- */

export async function updateProfileAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  // Identity comes from the session, never from the form.
  const user = await getSessionUser();
  if (!user) {
    return { status: "error", message: "Sua sessão expirou. Entre novamente." };
  }

  const supabase = await createClient();

  // The role decides which optional fields exist, so it is read before validating.
  const { data: current } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (!current) {
    return { status: "error", message: "Perfil não encontrado." };
  }

  const raw = {
    displayName: text(formData, "displayName"),
    bio: text(formData, "bio"),
    isPublic: checked(formData, "isPublic"),
    githubUrl: text(formData, "githubUrl"),
  };
  const part = readRolePart(current.role as AccountRole, formData);
  const values = { displayName: raw.displayName, bio: raw.bio, githubUrl: raw.githubUrl, ...part.values };

  const parsed = profileSchema.safeParse(raw);
  if (!parsed.success || part.errors) {
    return {
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: { ...(parsed.success ? {} : fieldErrorsFrom(parsed.error)), ...part.errors },
      values,
    };
  }

  const { data: updated, error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.displayName,
      bio: parsed.data.bio,
      // D-85: companies may publish their profile too. The database allows it for both roles.
      is_public: parsed.data.isPublic,
      github_url: parsed.data.githubUrl,
      ...part.columns,
    })
    .eq("id", user.id)
    .select("id")
    .maybeSingle();

  if (error || !updated) {
    return { status: "error", message: GENERIC_ERROR, values };
  }

  if (part.contact) {
    const { error: contactError } = await supabase.rpc("set_company_contact", {
      p_email: part.contact.email,
      p_phone: part.contact.phone,
      p_public: part.contact.isPublic,
    });
    if (contactError) return { status: "error", message: GENERIC_ERROR, values };
  }

  return { status: "success", message: "Perfil salvo.", values };
}
