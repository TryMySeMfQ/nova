import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { requireClient } from "@/features/identity/server/viewer";
import { createProjectAction } from "@/features/projects/actions";
import { ProjectForm } from "@/features/projects/components/project-form";

export const metadata: Metadata = { title: "Novo projeto", robots: { index: false } };

export default function NewProjectPage() {
  return (
    <PageShell
      title="Novo projeto"
      description="O projeto começa como rascunho. Depois de enviar para revisão, a moderação decide se ele fica público."
      width="wide"
    >
      <Suspense fallback={<FormSkeleton fields={4} />}>
        <NewProjectForm />
      </Suspense>
    </PageShell>
  );
}

async function NewProjectForm() {
  await requireClient("/meus-projetos/novo");
  return (
    <div className="grid gap-6">
      <p className="text-sm text-muted-foreground">
        Sem ideia pronta?{" "}
        <Link href="/meus-projetos/assistente" className="underline underline-offset-4">
          Converse com o Assistente Nova
        </Link>{" "}
        e receba um rascunho para revisar.
      </p>
      <ProjectForm action={createProjectAction} submitLabel="Criar rascunho" cancelHref="/meus-projetos" />
    </div>
  );
}
