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
import { EXPERIENCE_LABELS } from "@/features/identity/constants";
import { BodyForm } from "@/components/form/body-form";
import { Badge } from "@/components/ui/badge";
import { postCommentAction, deleteCommentAction } from "@/features/comments/actions";
import { listComments } from "@/features/comments/server/queries";
import { createReportAction } from "@/features/reports/actions";
import { ReportButton } from "@/features/reports/components/report-forms";
import { sendTeamProposalAction } from "@/features/teams/actions";
import { TeamProposalForm } from "@/features/teams/components/team-forms";
import { listMyTeams } from "@/features/teams/server/queries";
import { sendProposalAction, withdrawProposalAction } from "@/features/projects/actions";
import { ProjectStatusBadge, ProposalStatusBadge } from "@/features/projects/components/status-badge";
import { ProposalForm } from "@/features/projects/components/proposal-form";
import { formatRange } from "@/features/projects/money";
import { getMyProposalFor, getProject } from "@/features/projects/server/queries";
import { listProjectSkills } from "@/features/skills/server/queries";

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
  // Only published projects are public. Owners see their own at any status. A developer
  // with a proposal on it also sees it afterwards (RLS only returns those rows).
  const afterPublishing = ["in_progress", "completed", "closed", "cancelled"].includes(project.status);
  if (project.status !== "published" && !isOwner && !(viewer?.role === "developer" && afterPublishing)) notFound();

  const skills = await listProjectSkills(project.id);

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

      <dl className="grid gap-4 panel p-5 sm:grid-cols-3">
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
        {project.difficulty ? (
          <div className="grid gap-1">
            <dt className="text-sm text-muted-foreground">Nível desejado</dt>
            <dd>{EXPERIENCE_LABELS[project.difficulty]}</dd>
          </div>
        ) : null}
        {project.deadline ? (
          <div className="grid gap-1">
            <dt className="text-sm text-muted-foreground">Prazo</dt>
            <dd>{dateFormat.format(new Date(`${project.deadline}T00:00:00`))}</dd>
          </div>
        ) : null}
      </dl>

      {skills && skills.length > 0 ? (
        <ul aria-label="Tecnologias" className="flex flex-wrap gap-1.5">
          {skills.map((skill) => (
            <li key={skill.slug}>
              <Badge variant="secondary">{skill.name}</Badge>
            </li>
          ))}
        </ul>
      ) : null}

      <section aria-labelledby="descricao" className="grid gap-2">
        <h2 id="descricao" className="text-lg font-medium">
          Descrição
        </h2>
        <p className="whitespace-pre-line">{project.description}</p>
      </section>

      <p className="text-sm text-muted-foreground">
        A Nova não processa pagamentos. O acordo financeiro é feito diretamente entre contratante e desenvolvedor.
      </p>

      <ProposalArea
        projectId={project.id}
        status={project.status}
        modality={project.modality}
        isOwner={isOwner}
        viewer={viewer}
      />

      {viewer && !isOwner ? (
        <ReportButton action={createReportAction.bind(null, "project", project.id)} label="Denunciar este projeto" />
      ) : null}

      {["published", "in_progress", "completed"].includes(project.status) ? (
        <Suspense fallback={null}>
          <Comments projectId={project.id} canPost={project.status === "published"} viewer={viewer} />
        </Suspense>
      ) : null}
    </PageShell>
  );
}

async function ProposalArea({
  projectId,
  status,
  modality,
  isOwner,
  viewer,
}: {
  projectId: string;
  status: string;
  modality: "individual" | "team";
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
      <section aria-labelledby="propor" className="grid gap-3 panel p-5">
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
      <p className="panel p-5 text-muted-foreground">
        Contas de contratante não enviam propostas. Para participar de projetos, use uma conta de desenvolvedor.
      </p>
    );
  }

  const mine = await getMyProposalFor(projectId, viewer.id);
  if (status !== "published" && !mine) return null;
  const myTeams = modality === "team" && status === "published" ? (await listMyTeams()).filter((t) => t.leader_id === viewer.id) : [];

  if (mine && ["pending", "shortlisted", "accepted", "rejected"].includes(mine.status)) {
    return (
      <section aria-labelledby="minha-proposta" className="grid gap-3 panel p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="minha-proposta" className="text-lg font-medium">
            Sua proposta
          </h2>
          <ProposalStatusBadge status={mine.status} />
        </div>
        <p className="whitespace-pre-line text-muted-foreground">{mine.message}</p>
        {mine.status === "accepted" ? (
          <Button asChild className="justify-self-start">
            <Link href="/contratacoes">Ver minhas contratações</Link>
          </Button>
        ) : null}
        {mine.status === "rejected" ? (
          <p className="text-sm text-muted-foreground">O contratante não selecionou esta proposta.</p>
        ) : null}
        {mine.status === "pending" || mine.status === "shortlisted" ? (
        <div className="max-w-xs">
          <ConfirmActionForm
            action={withdrawProposalAction.bind(null, mine.id)}
            label="Retirar proposta"
            pendingLabel="Retirando…"
            confirmMessage="Retirar esta proposta? Você poderá enviar uma nova depois."
          />
        </div>
        ) : null}
      </section>
    );
  }

  return (
    <section aria-labelledby="propor" className="grid gap-4 panel p-5">
      <h2 id="propor" className="text-lg font-medium">
        Enviar proposta
      </h2>
      {mine?.status === "withdrawn" ? (
        <Alert role="status">
          <AlertDescription>Você retirou uma proposta anterior. Pode enviar uma nova.</AlertDescription>
        </Alert>
      ) : null}
      {modality === "team" ? (
        myTeams.length === 0 ? (
          <p className="text-muted-foreground">
            Este projeto é para equipes. Só a liderança de uma equipe pode propor.{" "}
            <Link href="/equipes" className="text-primary-text underline underline-offset-4">
              Crie ou gerencie suas equipes
            </Link>
            .
          </p>
        ) : (
          <TeamProposalForm action={sendTeamProposalAction.bind(null, projectId)} teams={myTeams} />
        )
      ) : (
        <ProposalForm action={sendProposalAction.bind(null, projectId)} />
      )}
    </section>
  );
}

async function Comments({
  projectId,
  canPost,
  viewer,
}: {
  projectId: string;
  canPost: boolean;
  viewer: Awaited<ReturnType<typeof getViewer>>;
}) {
  if (!viewer) {
    return (
      <section aria-labelledby="comentarios" className="grid gap-2 panel p-5">
        <h2 id="comentarios" className="text-lg font-medium">
          Comentários
        </h2>
        <p className="text-muted-foreground">
          <Link href={`/entrar?next=${encodeURIComponent(`/projetos/${projectId}`)}`} className="text-primary-text underline underline-offset-4">
            Entre
          </Link>{" "}
          para ler e escrever comentários.
        </p>
      </section>
    );
  }
  const comments = await listComments(projectId);
  const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" });
  return (
    <section aria-labelledby="comentarios" className="grid gap-4">
      <h2 id="comentarios" className="text-lg font-medium">
        Comentários ({comments.length})
      </h2>
      <p className="text-sm text-muted-foreground">
        Comentários são públicos para quem está logado. Para tratar de proposta, valores ou dados pessoais, use a conversa
        privada. Nunca compartilhe senhas ou dados de cartão.
      </p>
      {comments.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-muted-foreground">
          Nenhum comentário ainda.
        </p>
      ) : (
        <ul className="grid gap-3">
          {comments.map((comment) => (
            <li key={comment.id} className="grid gap-2 panel p-4">
              <p className="text-sm text-muted-foreground">
                {comment.author?.display_name ?? "Participante"} · {dateFormat.format(new Date(comment.created_at))}
              </p>
              <p className="whitespace-pre-line">{comment.body}</p>
              {comment.author_id === viewer.id ? (
                <div className="max-w-xs">
                  <ConfirmActionForm
                    action={deleteCommentAction.bind(null, comment.id)}
                    label="Apagar"
                    pendingLabel="Apagando…"
                    confirmMessage="Apagar este comentário?"
                  />
                </div>
              ) : (
                <ReportButton action={createReportAction.bind(null, "comment", comment.id)} label="Denunciar comentário" id={`report-${comment.id}`} />
              )}
            </li>
          ))}
        </ul>
      )}
      {canPost ? (
        <BodyForm
          action={postCommentAction.bind(null, projectId)}
          label="Escreva um comentário"
          submitLabel="Comentar"
          pendingLabel="Enviando…"
          maxLength={1000}
        />
      ) : null}
    </section>
  );
}
