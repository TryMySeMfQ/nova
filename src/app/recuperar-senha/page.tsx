import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { ForgotPasswordForm } from "@/features/identity/components/forgot-password-form";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function ForgotPasswordPage() {
  return (
    <PageShell
      title="Recuperar senha"
      description="Informe o e-mail da sua conta e enviaremos um link para criar uma nova senha."
    >
      <ForgotPasswordForm />
    </PageShell>
  );
}
