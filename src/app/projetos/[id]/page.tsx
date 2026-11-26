import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ConfirmActionForm } from "@/components/form/confirm-action-form";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getViewer } from "@/features/identity/server/viewer";
import { sendProposalAction, withdrawProposalAction } from "@/features/projects/actions";
import { ProjectStatusBadge, ProposalStatusBadge } from "@/features/projects/components/status-badge";
import { ProposalForm } from "@/features/projects/components/proposal-form";
import { formatRange } from "@/features/projects/money";
import { getMyProposalFor, getProject } from "@/features/projects/server/queries";

export const metadata: Metadata = { title: "Projeto" };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long", year: "numeric" });

export default function ProjectDetailPage({ params }: PageProps<"/projetos/[id]">) {
  return (
    <Suspense
      fallback={
        <PageShell title="Projeto" width="wide">
          <div role="status" aria-busy="true" className="grid gap-3">
            <span className="sr-only">Carregando projeto…</span>
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-32 w-full" />
          </div>
        </PageShell>
      }
    >
      <ProjectDetail params={params} />
    </Suspense>
  );
}

async function ProjectDetail({ params }: { params: PageProps<"/projetos/[id]">["params"] }) {
  const { id } = await params;
  const [project, viewer] = await Promise.all([getProject(id), getViewer()]);
  if (!project) notFound();

  const isOwner = viewer?.id === project.owner_id;
  // Only published projects are public. Owners also see their own at any status.
  if (project.status !== "published" && !isOwner) notFound();

  return (
    <PageShell title={project.title} width="wide">
      <div className="flex flex-wrap items-center gap-3">
        {project.status !== "published" ? <ProjectStatusBadge status={project.status} /> : null}
        {project.published_at ? (
          <span className="text-sm text-muted-foreground">Publicado em {dateFormat.format(new Date(project.published_at))}</span>
        ) : null}
        {viewer ? (
          <span className="text-sm text-muted-foreground">Contratante: {project.owner?.display_name ?? "não informado"}</span>
        ) : (
          <span className="text-sm text-muted-foreground">
            <Link href={`/entrar?next=${encodeURIComponent(`/projetos/${project.id}`)}`} className="text-primary-text underline underline-offset-4">
              Entre
            </Link>{" "}
            para ver quem publicou.
          </span>
        )}
      </div>

      <dl className="grid gap-4 rounded-xl border border-border p-5 sm:grid-cols-3">
        <div className="grid gap-1">
          <dt className="text-sm text-muted-foreground">Remuneração</dt>
          <dd className="font-medium">{formatRange(project.remuneration_min_cents, project.remuneration_max_cents)}</dd>
        </div>
        <div className="grid gap-1">
          <dt className="text-sm text-muted-foreground">Vagas</dt>
          <dd className="font-medium">{project.slots}</dd>
        </div>
        {project.payment_note ? (
          <div className="grid gap-1">
            <dt className="text-sm text-muted-foreground">Sobre o pagamento</dt>
            <dd>{project.payment_note}</dd>
          </div>
        ) : null}
      </dl>

      <section aria-labelledby="descricao" className="grid gap-2">
        <h2 id="descricao" className="text-lg font-medium">
          Descrição
        </h2>
        <p className="whitespace-pre-line">{project.description}</p>
      </section>

      <p className="text-sm text-muted-foreground">
        A Nova não processa pagamentos. O acordo financeiro é feito diretamente entre contratante e desenvolvedor.
      </p>

      <ProposalArea projectId={project.id} status={project.status} isOwner={isOwner} viewer={viewer} />
    </PageShell>
  );
}

async function ProposalArea({
  projectId,
  status,
  isOwner,
  viewer,
}: {
  projectId: string;
  status: string;
  isOwner: boolean;
  viewer: Awaited<ReturnType<typeof getViewer>>;
}) {
  if (isOwner) {
    return (
      <Button asChild className="justify-self-start">
        <Link href={`/meus-projetos/${projectId}`}>Gerenciar este projeto</Link>
      </Button>
    );
  }

  if (!viewer) {
    return (
      <section aria-labelledby="propor" className="grid gap-3 rounded-xl border border-border p-5">
        <h2 id="propor" className="text-lg font-medium">
          Quer participar?
        </h2>
        <p className="text-muted-foreground">Crie uma conta de desenvolvedor ou entre para enviar uma proposta.</p>
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/cadastro">Criar conta</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/entrar?next=${encodeURIComponent(`/projetos/${projectId}`)}`}>Entrar</Link>
          </Button>
        </div>
      </section>
    );
  }

  if (viewer.role !== "developer") {
    return (
      <p className="rounded-xl border border-border p-5 text-muted-foreground">
        Contas de contratante não enviam propostas. Para participar de projetos, use uma conta de desenvolvedor.
      </p>
    );
  }

  if (status !== "published") return null;

  const mine = await getMyProposalFor(projectId, viewer.id);

  if (mine?.status === "pending") {
    return (
      <section aria-labelledby="minha-proposta" className="grid gap-3 rounded-xl border border-border p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="minha-proposta" className="text-lg font-medium">
            Sua proposta
          </h2>
          <ProposalStatusBadge status={mine.status} />
        </div>
        <p className="whitespace-pre-line text-muted-foreground">{mine.message}</p>
        <div className="max-w-xs">
          <ConfirmActionForm
            action={withdrawProposalAction.bind(null, mine.id)}
            label="Retirar proposta"
            pendingLabel="Retirando…"
            confirmMessage="Retirar esta proposta? Você poderá enviar uma nova depois."
          />
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="propor" className="grid gap-4 rounded-xl border border-border p-5">
      <h2 id="propor" className="text-lg font-medium">
        Enviar proposta
      </h2>
      {mine?.status === "withdrawn" ? (
        <Alert role="status">
          <AlertDescription>Você retirou uma proposta anterior. Pode enviar uma nova.</AlertDescription>
        </Alert>
      ) : null}
      <ProposalForm action={sendProposalAction.bind(null, projectId)} />
    </section>
  );
}
