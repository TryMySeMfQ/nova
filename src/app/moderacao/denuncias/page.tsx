import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/features/identity/server/viewer";
import { listOpenReports } from "@/features/reports/server/queries";
import { ReportStatusBadges } from "@/features/reports/components/report-status";
import { REPORT_REASON_LABEL, REPORT_TARGET_LABEL } from "@/features/reports/schemas";

export const metadata: Metadata = { title: "Denúncias", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default function ReportsPage() {
  return (
    <PageShell title="Denúncias" description="Denúncias abertas: as urgentes primeiro, depois da mais antiga para a mais recente." width="full">
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <Reports />
      </Suspense>
    </PageShell>
  );
}

async function Reports() {
  await requireStaff("/moderacao/denuncias");
  const reports = await listOpenReports();

  return (
    <div className="grid gap-6">
      <p className="text-sm text-muted-foreground">
        <Link href="/moderacao" className="text-primary-text underline underline-offset-4">
          Voltar à fila de projetos
        </Link>
      </p>
      {reports.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <p className="font-medium">Nenhuma denúncia aberta</p>
        </div>
      ) : (
        <ul className="grid gap-3">
          {reports.map((report) => (
            <li key={report.id} className="flex flex-wrap items-center justify-between gap-3 panel p-5">
              <div className="grid gap-1">
                <p className="font-medium">
                  {REPORT_TARGET_LABEL[report.target_type]} · {REPORT_REASON_LABEL[report.reason]}
                </p>
                <ReportStatusBadges status={report.status} reason={report.reason} triage={report.triage} />
                <p className="text-sm text-muted-foreground">
                  Por {report.reporter?.display_name ?? "conta removida"} em {dateFormat.format(new Date(report.created_at))}
                </p>
              </div>
              <Button asChild size="sm">
                <Link href={`/moderacao/denuncias/${report.id}`}>Analisar</Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
