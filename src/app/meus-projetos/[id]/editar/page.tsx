import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { requireClient } from "@/features/identity/server/viewer";
import { setProjectSkillsAction, updateProjectAction } from "@/features/projects/actions";
import { ProjectForm } from "@/features/projects/components/project-form";
import { centsToInput } from "@/features/projects/money";
import { getOwnProjectDetail } from "@/features/projects/server/queries";
import { EDITABLE } from "@/features/projects/status";
import { MAX_PROJECT_SKILLS } from "@/features/skills/constants";
import { SkillPicker } from "@/features/skills/components/skill-picker";
import { listProjectSkills, listSkillCatalog } from "@/features/skills/server/queries";

export const metadata: Metadata = { title: "Editar projeto", robots: { index: false } };

export default function EditProjectPage({ params }: PageProps<"/meus-projetos/[id]/editar">) {
  return (
    <PageShell breadcrumbs={[{ label: "Meus projetos", href: "/meus-projetos" }, { label: "Editar projeto" }]} title="Editar projeto" width="wide">
      <Suspense fallback={<FormSkeleton fields={4} />}>
        <EditProject params={params} />
      </Suspense>
    </PageShell>
  );
}

async function EditProject({ params }: { params: PageProps<"/meus-projetos/[id]/editar">["params"] }) {
  const { id } = await params;
  const viewer = await requireClient(`/meus-projetos/${id}/editar`);
  const detail = await getOwnProjectDetail(id, viewer.id);
  if (!detail) notFound();
  const { project } = detail;
  if (!EDITABLE.includes(project.status)) redirect(`/meus-projetos/${id}`);

  const [catalog, mine] = await Promise.all([listSkillCatalog(), listProjectSkills(id)]);

  return (
    <div className="grid gap-6">
      {project.status === "published" ? (
        <Alert role="note">
          <AlertDescription>
            Este projeto está publicado. Ao salvar, ele volta para a revisão da moderação e some da lista pública até ser
            aprovado de novo.
          </AlertDescription>
        </Alert>
      ) : null}
      <ProjectForm
        action={updateProjectAction.bind(null, id)}
        submitLabel={project.status === "published" ? "Salvar e reenviar para revisão" : "Salvar"}
        cancelHref={`/meus-projetos/${id}`}
        canChooseModality={project.status !== "published"}
        initial={{
          title: project.title,
          description: project.description,
          min: centsToInput(project.remuneration_min_cents),
          max: centsToInput(project.remuneration_max_cents),
          paymentNote: project.payment_note ?? "",
          slots: String(project.slots),
          modality: project.modality,
          deadline: project.deadline ?? "",
          difficulty: project.difficulty ?? "",
        }}
      />
      {catalog && catalog.length > 0 && mine ? (
        <SkillPicker
          catalog={catalog}
          initialIds={mine.map((skill) => skill.id)}
          action={setProjectSkillsAction.bind(null, id)}
          max={MAX_PROJECT_SKILLS}
          heading="Tecnologias do projeto"
          hint={`Escolha até ${MAX_PROJECT_SKILLS} tecnologias usadas neste projeto. Ajudam no filtro de Explorar projetos e nas sugestões do Novadev Match.`}
          submitLabel="Salvar tecnologias"
        />
      ) : null}
    </div>
  );
}
