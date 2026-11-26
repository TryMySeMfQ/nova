import type { Metadata } from "next";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { SignInForm } from "@/features/identity/components/sign-in-form";
import { safeNext } from "@/features/identity/safe-redirect";

export const metadata: Metadata = { title: "Entrar" };

export default function SignInPage({ searchParams }: PageProps<"/entrar">) {
  return (
    <PageShell title="Entrar" description="Acesse sua conta da Nova.">
      <Suspense fallback={<FormSkeleton />}>
        <SignInContent searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function SignInContent({
  searchParams,
}: {
  searchParams: PageProps<"/entrar">["searchParams"];
}) {
  const params = await searchParams;
  const rawNext = typeof params.next === "string" ? params.next : undefined;
  const next = rawNext ? safeNext(rawNext) : undefined;
  const invalidLink = params.erro === "link-invalido";

  return (
    <div className="grid gap-6">
      {invalidLink ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>
            Esse link é inválido ou já expirou. Entre com sua senha ou peça um novo link de
            recuperação.
          </AlertDescription>
        </Alert>
      ) : null}
      <SignInForm next={next} />
    </div>
  );
}
