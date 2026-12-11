import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { requireStaff } from "@/features/identity/server/viewer";
import { formatRange } from "@/features/projects/money";
import { listReviewQueue } from "@/features/projects/server/queries";
import { reviewProjectAction } from "@/features/staff/actions";
import { ReviewForm } from "@/features/staff/components/review-form";

export const metadata: Metadata = { title: "Moderação", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default function ModerationPage() {
  return (
    <PageShell
      title="Moderação"
      description="Projetos aguardando revisão. Aprove para publicar ou rejeite com um motivo claro."
      width="full"
    >
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <Queue />
      </Suspense>
    </PageShell>
  );
}

async function Queue() {
  const viewer = await requireStaff("/moderacao");
  const queue = await listReviewQueue();

  return (
    <div className="grid gap-6">
      <p className="flex flex-wrap gap-4 text-sm text-muted-foreground">
        <Link href="/moderacao/denuncias" className="text-primary-text underline underline-offset-4">
          Denúncias
        </Link>
        <Link href="/moderacao/imagens" className="text-primary-text underline underline-offset-4">
          Imagens
        </Link>
        {viewer.staffRole === "administrator" ? (
          <>
            <Link href="/admin/equipe" className="text-primary-text underline underline-offset-4">
              Gerenciar a equipe de staff
            </Link>
            <Link href="/admin/auditoria" className="text-primary-text underline underline-offset-4">
              Auditoria
            </Link>
            <Link href="/admin/gamificacao" className="text-primary-text underline underline-offset-4">
              Gamificação
            </Link>
          </>
        ) : null}
      </p>

      {queue.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <p className="font-medium">Nenhum projeto aguardando revisão</p>
          <p className="mt-1 text-sm text-muted-foreground">Quando um contratante enviar um projeto, ele aparece aqui.</p>
        </div>
      ) : (
        <ul className="grid gap-6">
          {queue.map((project) => (
            <li key={project.id} className="grid gap-4 panel p-5">
              <div className="grid gap-1">
                <h2 className="text-xl font-semibold">{project.title}</h2>
                <p className="text-sm text-muted-foreground">
                  Contratante: {project.owner?.display_name ?? "não informado"}
                  {project.submitted_at ? ` · enviado em ${dateFormat.format(new Date(project.submitted_at))}` : null}
                </p>
              </div>
              <p className="text-sm">
                <span className="text-muted-foreground">Remuneração:</span>{" "}
                <strong>{formatRange(project.remuneration_min_cents, project.remuneration_max_cents)}</strong>
                {" · "}
                <span className="text-muted-foreground">Vagas:</span> {project.slots}
                {project.payment_note ? (
                  <>
                    {" · "}
                    <span className="text-muted-foreground">Pagamento:</span> {project.payment_note}
                  </>
                ) : null}
              </p>
              <p className="whitespace-pre-line rounded-lg bg-muted p-4 text-sm">{project.description}</p>
              <ReviewForm projectId={project.id} action={reviewProjectAction.bind(null, project.id)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
