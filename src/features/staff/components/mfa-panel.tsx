"use client";

import { useActionState, useState, useTransition } from "react";
import { FormMessage } from "@/components/form/form-message";
import { TextField } from "@/components/form/text-field";
import { Button } from "@/components/ui/button";
import { startTotpEnrollmentAction, verifyTotpAction, type MfaState } from "@/features/identity/mfa-actions";

type MfaPanelProps = {
  /** Existing verified authenticator factor, if the user already enrolled. */
  verifiedFactorId: string | null;
  next: string;
};

export function MfaPanel({ verifiedFactorId, next }: MfaPanelProps) {
  const [enrollment, setEnrollment] = useState<MfaState | null>(null);
  const [pendingStart, startTransition] = useTransition();

  const factorId = verifiedFactorId ?? enrollment?.factorId ?? null;

  if (!factorId) {
    return (
      <div className="grid gap-4">
        {enrollment?.status === "error" ? <FormMessage state={enrollment} /> : null}
        <Button
          className="justify-self-start"
          disabled={pendingStart}
          aria-busy={pendingStart}
          onClick={() => startTransition(async () => setEnrollment(await startTotpEnrollmentAction()))}
        >
          {pendingStart ? "Preparando…" : "Ativar verificação em duas etapas"}
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      {enrollment?.qrCode ? (
        <section aria-labelledby="qr-title" className="grid gap-3 rounded-xl border border-border p-5">
          <h2 id="qr-title" className="text-lg font-medium">
            1. Adicione a Nova ao seu aplicativo autenticador
          </h2>
          <p className="text-sm text-muted-foreground">
            Abra o Google Authenticator, Microsoft Authenticator ou similar e escaneie o código abaixo.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={enrollment.qrCode}
            alt="Código QR para adicionar a Nova ao aplicativo autenticador"
            className="size-44 rounded-lg bg-white p-2"
          />
          <p className="text-sm text-muted-foreground">
            Se não conseguir escanear, digite esta chave no aplicativo:
          </p>
          <code className="w-fit rounded-md bg-muted px-3 py-1.5 text-sm break-all">{enrollment.secret}</code>
        </section>
      ) : null}

      <CodeForm factorId={factorId} next={next} step={enrollment?.qrCode ? "2. Digite o código gerado" : "Digite o código do aplicativo"} />
    </div>
  );
}

function CodeForm({ factorId, next, step }: { factorId: string; next: string; step: string }) {
  const [state, formAction, pending] = useActionState(verifyTotpAction, { status: "idle" } as MfaState);

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <h2 className="text-lg font-medium">{step}</h2>
      <FormMessage state={state} />
      <input type="hidden" name="factorId" value={factorId} />
      <input type="hidden" name="next" value={next} />
      <TextField
        id="code"
        name="code"
        label="Código de 6 números"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={7}
        required
        error={state.fieldErrors?.code?.[0]}
      />
      <Button type="submit" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? "Verificando…" : "Confirmar"}
      </Button>
    </form>
  );
}
