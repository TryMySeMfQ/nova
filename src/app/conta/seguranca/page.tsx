import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { safeNext } from "@/features/identity/safe-redirect";
import { requireViewer } from "@/features/identity/server/viewer";
import { MfaPanel } from "@/features/staff/components/mfa-panel";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Segurança da conta", robots: { index: false } };

export default function SecurityPage({ searchParams }: PageProps<"/conta/seguranca">) {
  return (
    <PageShell
      title="Segurança da conta"
      description="A equipe de staff precisa confirmar o acesso com um aplicativo autenticador."
      width="wide"
    >
      <Suspense fallback={<FormSkeleton fields={2} />}>
        <Security searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Security({ searchParams }: { searchParams: PageProps<"/conta/seguranca">["searchParams"] }) {
  const params = await searchParams;
  const next = safeNext(Array.isArray(params.next) ? params.next[0] : params.next, "/moderacao");

  const viewer = await requireViewer("/conta/seguranca");
  // Two-factor is required for staff now; for other users it comes later (F-09).
  if (!viewer.staffRole) notFound();

  if (viewer.aal === "aal2") {
    return (
      <div className="grid gap-4">
        <Alert role="status">
          <AlertDescription>A verificação em duas etapas está ativa nesta sessão.</AlertDescription>
        </Alert>
        <Button asChild className="justify-self-start">
          <Link href={next}>Continuar</Link>
        </Button>
      </div>
    );
  }

  const supabase = await createClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const verified = factors?.totp?.[0]?.id ?? null;

  return (
    <div className="grid gap-6">
      <p className="text-muted-foreground">
        {verified
          ? "Digite o código de 6 números que aparece no seu aplicativo autenticador para entrar na área de staff."
          : "Você ainda não configurou o aplicativo autenticador. Configure agora para acessar a área de staff."}
      </p>
      <MfaPanel verifiedFactorId={verified} next={next} />
    </div>
  );
}
