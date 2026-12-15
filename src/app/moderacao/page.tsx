import { Flag, Image as ImageIcon, ShieldAlert, Trophy, UserCog, History } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { requireStaff } from "@/features/identity/server/viewer";
import { formatRange } from "@/features/projects/money";
import { listReviewQueue } from "@/features/projects/server/queries";
import { ReportStatusBadges } from "@/features/reports/components/report-status";
import { countOpenReportsBreakdown, countReportsByStatus, listRecentReports } from "@/features/reports/server/queries";
import { REPORT_REASON_LABEL, REPORT_TARGET_LABEL } from "@/features/reports/schemas";
import { reviewProjectAction } from "@/features/staff/actions";
import { ReviewForm } from "@/features/staff/components/review-form";

const QUICK_ACTIONS = [
  { href: "/moderacao/denuncias", label: "Denúncias", icon: Flag, adminOnly: false },
  { href: "/moderacao/medidas", label: "Medidas", icon: ShieldAlert, adminOnly: false },
  { href: "/moderacao/imagens", label: "Imagens", icon: ImageIcon, adminOnly: false },
  { href: "/admin/equipe", label: "Equipe de staff", icon: UserCog, adminOnly: true },
  { href: "/admin/auditoria", label: "Auditoria", icon: History, adminOnly: true },
  { href: "/admin/gamificacao", label: "Gamificação", icon: Trophy, adminOnly: true },
] as const;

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
  const [queue, reportCounts, openBreakdown, recentReports] = await Promise.all([
    listReviewQueue(),
    countReportsByStatus(),
    countOpenReportsBreakdown(),
    listRecentReports(5),
  ]);

  return (
    <div className="grid gap-6">
      <dl className="grid grid-cols-2 divide-x divide-y divide-border panel text-center sm:grid-cols-4 sm:divide-y-0">
        <div className="grid gap-1 p-4">
          <dd className="font-heading text-3xl font-semibold">{queue.length}</dd>
          <dt className="text-sm text-muted-foreground">projetos aguardando revisão</dt>
        </div>
        <div className="grid gap-1 p-4">
          <dd className="font-heading text-3xl font-semibold">{reportCounts.open}</dd>
          <dt className="text-sm text-muted-foreground">denúncias pendentes</dt>
        </div>
        <div className="grid gap-1 p-4">
          <dd className="font-heading text-3xl font-semibold">{reportCounts.resolved}</dd>
          <dt className="text-sm text-muted-foreground">denúncias resolvidas</dt>
        </div>
        <div className="grid gap-1 p-4">
          <dd className="font-heading text-3xl font-semibold">{reportCounts.dismissed}</dd>
          <dt className="text-sm text-muted-foreground">denúncias arquivadas</dt>
        </div>
      </dl>

      <section className="grid gap-3" aria-labelledby="situacao-denuncias">
        <h2 id="situacao-denuncias" className="text-lg font-semibold">
          Denúncias abertas por situação
        </h2>
        <dl className="grid grid-cols-2 divide-x divide-y divide-border panel text-center sm:grid-cols-4 sm:divide-y-0">
          <div className="grid gap-1 p-4">
            <dd className={`font-heading text-3xl font-semibold ${openBreakdown.urgent > 0 ? "text-destructive" : ""}`}>{openBreakdown.urgent}</dd>
            <dt className="text-sm text-muted-foreground">{openBreakdown.urgent === 1 ? "caso urgente" : "casos urgentes"}</dt>
          </div>
          <div className="grid gap-1 p-4">
            <dd className="font-heading text-3xl font-semibold">{openBreakdown.inReview}</dd>
            <dt className="text-sm text-muted-foreground">em análise</dt>
          </div>
          <div className="grid gap-1 p-4">
            <dd className="font-heading text-3xl font-semibold">{openBreakdown.awaitingInfo}</dd>
            <dt className="text-sm text-muted-foreground">aguardando informações</dt>
          </div>
          <div className="grid gap-1 p-4">
            <dd className="font-heading text-3xl font-semibold">{openBreakdown.forwarded}</dd>
            <dt className="text-sm text-muted-foreground">{openBreakdown.forwarded === 1 ? "encaminhada" : "encaminhadas"}</dt>
          </div>
        </dl>
      </section>

      <section className="grid gap-3" aria-labelledby="acoes-rapidas">
        <h2 id="acoes-rapidas" className="text-lg font-semibold">
          Ações rápidas
        </h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {QUICK_ACTIONS.filter((action) => !action.adminOnly || viewer.staffRole === "administrator").map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link
                href={href}
                className="grid justify-items-center gap-2 panel p-4 text-center transition-colors hover:border-primary/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <Icon aria-hidden="true" className="size-5 text-primary" />
                <span className="text-sm font-medium">{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="grid gap-3" aria-labelledby="denuncias-recentes">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="denuncias-recentes" className="text-lg font-semibold">
            Denúncias recentes
          </h2>
          <Link href="/moderacao/denuncias" className="text-sm text-primary-text underline underline-offset-4">
            Ver todas as pendentes
          </Link>
        </div>
        {recentReports.length === 0 ? (
          <p className="panel p-5 text-sm text-muted-foreground">Nenhuma denúncia registrada ainda.</p>
        ) : (
          <ul className="grid gap-3">
            {recentReports.map((report) => (
              <li key={report.id}>
                <Link
                  href={`/moderacao/denuncias/${report.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 panel p-4 transition-colors hover:border-primary/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="grid gap-1">
                    <span className="font-medium">
                      {REPORT_TARGET_LABEL[report.target_type]} · {REPORT_REASON_LABEL[report.reason]}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      Por {report.reporter?.display_name ?? "conta removida"} em {dateFormat.format(new Date(report.created_at))}
                    </span>
                  </span>
                  <ReportStatusBadges status={report.status} reason={report.reason} triage={report.triage} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-3" aria-labelledby="fila-projetos">
        <h2 id="fila-projetos" className="text-lg font-semibold">
          Projetos aguardando revisão
        </h2>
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
                  <h3 className="text-xl font-semibold">{project.title}</h3>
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
      </section>
    </div>
  );
}
