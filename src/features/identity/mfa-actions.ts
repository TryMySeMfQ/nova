"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "./safe-redirect";
import { getViewer } from "./server/viewer";
import type { ActionState } from "./types";

export type MfaState = ActionState & {
  factorId?: string;
  qrCode?: string;
  secret?: string;
};

const GENERIC = "Não foi possível concluir agora. Tente novamente em instantes.";

/** Starts TOTP enrollment (authenticator app). Staff only for now (F-09). */
export async function startTotpEnrollmentAction(): Promise<MfaState> {
  const viewer = await getViewer();
  if (!viewer?.staffRole) return { status: "error", message: "Você não tem permissão para esta ação." };

  const supabase = await createClient();

  // Drop abandoned, unverified enrollments so a new one can start cleanly.
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const factor of factors?.all ?? []) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: "Nova",
    friendlyName: `Aplicativo autenticador ${Date.now()}`,
  });
  if (error || !data) return { status: "error", message: GENERIC };

  return {
    status: "success",
    factorId: data.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
  };
}

/** Verifies a 6-digit code. On success the session becomes AAL2. */
export async function verifyTotpAction(_prev: MfaState, formData: FormData): Promise<MfaState> {
  const viewer = await getViewer();
  if (!viewer?.staffRole) return { status: "error", message: "Você não tem permissão para esta ação." };

  const factorId = String(formData.get("factorId") ?? "");
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  const next = safeNext(formData.get("next"), "/moderacao");

  if (!/^\d{6}$/.test(code)) {
    return {
      status: "error",
      message: "Digite o código de 6 números do aplicativo.",
      fieldErrors: { code: ["O código tem 6 números."] },
      factorId,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) {
    return {
      status: "error",
      message: "Código inválido ou expirado. Confira a hora do celular e tente de novo.",
      factorId,
    };
  }

  redirect(next);
}
