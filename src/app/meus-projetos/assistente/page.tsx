import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { requireClient } from "@/features/identity/server/viewer";
import { ProjectAssistant } from "@/features/ai/components/project-assistant";

export const metadata: Metadata = { title: "Assistente Nova", robots: { index: false } };

export default function AssistantPage() {
  return (
    <PageShell
      title="Assistente Nova"
      description="Conte a sua ideia e receba ajuda para transformá-la em um rascunho de projeto. Você revisa, edita e confirma cada passo."
      width="wide"
    >
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <Assistant />
      </Suspense>
    </PageShell>
  );
}

async function Assistant() {
  await requireClient("/meus-projetos/assistente");
  return (
    <div className="grid gap-6">
      <p className="text-sm text-muted-foreground">
        O assistente usa inteligência artificial e pode errar: confira tudo. Prefere preencher sozinho?{" "}
        <Link href="/meus-projetos/novo" className="underline underline-offset-4">
          Criar projeto manualmente
        </Link>
        .
      </p>
      <ProjectAssistant />
    </div>
  );
}
