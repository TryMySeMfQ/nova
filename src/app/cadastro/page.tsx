import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { SignUpForm } from "@/features/identity/components/sign-up-form";

export const metadata: Metadata = { title: "Criar conta" };

export default function SignUpPage() {
  return (
    <PageShell
      title="Criar conta"
      description="Cadastro gratuito para maiores de 18 anos. Enviaremos um link de confirmação para o seu e-mail."
    >
      <SignUpForm />
    </PageShell>
  );
}
