import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { requireStaff } from "@/features/identity/server/viewer";
import { applyMeasureAction } from "@/features/measures/actions";
import { ApplyMeasureForm } from "@/features/measures/components/measure-forms";
import { listMeasuresForUser } from "@/features/measures/server/queries";
import { ADMIN_ONLY_MEASURES, MEASURE_TYPE_LABEL, MEASURE_TYPES } from "@/features/measures/schemas";
import { resolveReportAction } from "@/features/reports/actions";
import { ResolveReportForm } from "@/features/reports/components/report-forms";
import { ReportStatusBadges } from "@/features/reports/components/report-status";
import { TriageControls } from "@/features/reports/components/triage-controls";
import { getReport, getReportedComment, getReportedReview, readReportedConversation } from "@/features/reports/server/queries";
import { REPORT_REASON_LABEL, REPORT_TARGET_LABEL, actionsFor } from "@/features/reports/schemas";

export const metadata: Metadata = { title: "Analisar denúncia", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default function ReportPage({ params }: PageProps<"/moderacao/denuncias/[id]">) {
  return (
    <PageShell title="Analisar denúncia" width="wide">
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <Report params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Report({ params }: { params: PageProps<"/moderacao/denuncias/[id]">["params"] }) {
  const { id } = await params;
  const viewer = await requireStaff(`/moderacao/denuncias/${id}`);
  const report = await getReport(id);
  if (!report) notFound();

  const isOpen = report.status === "open";
  const comment = report.target_type === "comment" ? await getReportedComment(report.target_id) : null;
  const review = report.target_type === "review" ? await getReportedReview(report.target_id) : null;
  // Reading a reported chat is audited by the database every time this page opens it.
  const messages = isOpen && report.target_type === "message" ? await readReportedConversation(report.id) : [];
  const priorMeasures = report.target_type === "profile" ? await listMeasuresForUser(report.target_id) : [];
  const availableMeasures = viewer.staffRole === "administrator" ? MEASURE_TYPES : MEASURE_TYPES.filter((measure) => !ADMIN_ONLY_MEASURES.includes(measure));

  return (
    <div className="grid gap-6">
      <dl className="grid gap-3 panel p-5 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-muted-foreground">Alvo</dt>
          <dd className="font-medium">{REPORT_TARGET_LABEL[report.target_type]}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Motivo</dt>
          <dd className="font-medium">{REPORT_REASON_LABEL[report.reason]}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Situação</dt>
          <dd>
            <ReportStatusBadges status={report.status} reason={report.reason} triage={report.triage} />
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Denunciante</dt>
          <dd>{report.reporter?.display_name ?? "conta removida"}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Em</dt>
          <dd>{dateFormat.format(new Date(report.created_at))}</dd>
        </div>
        {report.details ? (
          <div className="sm:col-span-2">
            <dt className="text-sm text-muted-foreground">Detalhes</dt>
            <dd className="whitespace-pre-line">{report.details}</dd>
          </div>
        ) : null}
      </dl>

      {report.target_type === "project" ? (
        <p>
          <Link href={`/projetos/${report.target_id}`} className="text-primary-text underline underline-offset-4">
            Abrir o projeto denunciado
          </Link>
        </p>
      ) : null}
      {report.target_type === "profile" ? (
        <p>
          <Link href={`/desenvolvedores/${report.target_id}`} className="text-primary-text underline underline-offset-4">
            Abrir o perfil denunciado
          </Link>
        </p>
      ) : null}

      {comment ? (
        <section className="grid gap-2 panel p-5" aria-label="Comentário denunciado">
          <p className="text-sm text-muted-foreground">
            {comment.author?.display_name ?? "Autor"} · {dateFormat.format(new Date(comment.created_at))}
          </p>
          <p className="whitespace-pre-line">{comment.body}</p>
        </section>
      ) : null}

      {review ? (
        <section className="grid gap-2 panel p-5" aria-label="Avaliação denunciada">
          <p className="text-sm text-muted-foreground">
            {review.rating} de 5 estrelas · {dateFormat.format(new Date(review.created_at))}
            {review.hidden_at ? " · já oculta" : null}
          </p>
          <p className="whitespace-pre-line">{review.comment ?? "Sem comentário."}</p>
        </section>
      ) : null}

      {report.target_type === "message" && isOpen ? (
        <section className="grid gap-3" aria-label="Conversa denunciada">
          <Alert role="note">
            <AlertDescription>
              Você está lendo uma conversa privada por causa desta denúncia. Esse acesso foi registrado na auditoria. As
              mensagens mais recentes aparecem primeiro.
            </AlertDescription>
          </Alert>
          <ul className="grid gap-2">
            {messages.map((message) => (
              <li
                key={message.id}
                className={`rounded-lg border p-3 text-sm ${message.id === report.target_id ? "border-destructive" : "border-border"}`}
              >
                <p className="text-xs text-muted-foreground">
                  {dateFormat.format(new Date(message.created_at))}
                  {message.id === report.target_id ? " · mensagem denunciada" : ""}
                </p>
                <p className="whitespace-pre-line">{message.body}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {report.target_type === "profile" ? (
        <section className="grid gap-4 panel p-5" aria-labelledby="medidas">
          <h2 id="medidas" className="text-lg font-semibold">
            Medidas sobre este perfil
          </h2>
          {priorMeasures.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma medida aplicada a este perfil ainda.</p>
          ) : (
            <ul className="grid gap-2">
              {priorMeasures.map((measure) => (
                <li key={measure.id} className="grid gap-0.5 rounded-lg border border-border p-3 text-sm">
                  <p className="font-medium">
                    {MEASURE_TYPE_LABEL[measure.measure_type]} · {dateFormat.format(new Date(measure.created_at))}
                  </p>
                  <p className="text-muted-foreground">{measure.justification}</p>
                  {measure.appeal_text ? <p className="text-muted-foreground">Contestação: {measure.appeal_text}</p> : null}
                </li>
              ))}
            </ul>
          )}
          <ApplyMeasureForm action={applyMeasureAction.bind(null, report.target_id, report.id)} measures={availableMeasures} />
        </section>
      ) : null}

      {isOpen ? <TriageControls reportId={report.id} current={report.triage} /> : null}

      {isOpen ? (
        <ResolveReportForm action={resolveReportAction.bind(null, report.id)} actions={actionsFor(report.target_type)} />
      ) : (
        <Alert role="status">
          <AlertDescription>Esta denúncia já foi encerrada.</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
