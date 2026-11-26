import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ResetPasswordForm } from "@/features/identity/components/reset-password-form";
import { getSessionUser } from "@/features/identity/server/session";

export const metadata: Metadata = { title: "Nova senha" };

export default function ResetPasswordPage() {
  return (
    <PageShell title="Criar nova senha" description="Escolha uma nova senha para a sua conta.">
      <Suspense fallback={<FormSkeleton />}>
        <ResetPasswordContent />
      </Suspense>
    </PageShell>
  );
}

async function ResetPasswordContent() {
  // The recovery link signs the user in; without a session there is nothing to reset.
  const user = await getSessionUser();

  if (!user) {
    return (
      <div className="grid gap-4">
        <Alert variant="destructive" role="alert">
          <AlertDescription>
            Seu link expirou ou já foi usado. Peça um novo link de recuperação.
          </AlertDescription>
        </Alert>
        <Button asChild className="justify-self-start">
          <Link href="/recuperar-senha">Pedir novo link</Link>
        </Button>
      </div>
    );
  }

  return <ResetPasswordForm />;
}
