import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Badge } from "@/components/ui/badge";
import { requireStaff } from "@/features/identity/server/viewer";
import { listAllMeasures } from "@/features/measures/server/queries";
import { MEASURE_TYPE_LABEL } from "@/features/measures/schemas";

export const metadata: Metadata = { title: "Medidas", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default function MeasuresPage() {
  return (
    <PageShell
      title="Medidas"
      description="Histórico de orientações, advertências, restrições e encaminhamentos aplicados a contas."
      width="full"
    >
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <Measures />
      </Suspense>
    </PageShell>
  );
}

async function Measures() {
  await requireStaff("/moderacao/medidas");
  const measures = await listAllMeasures();

  return (
    <div className="grid gap-6">
      <p className="text-sm text-muted-foreground">
        <Link href="/moderacao" className="text-primary-text underline underline-offset-4">
          Voltar à moderação
        </Link>
      </p>
      {measures.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <p className="font-medium">Nenhuma medida aplicada ainda</p>
        </div>
      ) : (
        <ul className="grid gap-3">
          {measures.map((measure) => (
            <li key={measure.id} className="grid gap-1 panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">
                  {MEASURE_TYPE_LABEL[measure.measure_type]} · {measure.target?.display_name ?? "conta removida"}
                </p>
                {measure.appealed_at ? <Badge variant="outline">Contestada</Badge> : null}
              </div>
              <p className="text-sm text-muted-foreground">
                Por {measure.staff?.display_name ?? "staff"} em {dateFormat.format(new Date(measure.created_at))}
                {measure.expires_at ? ` · até ${dateFormat.format(new Date(measure.expires_at))}` : null}
              </p>
              <p className="text-sm">{measure.justification}</p>
              {measure.appeal_text ? (
                <p className="text-sm text-muted-foreground">Contestação: {measure.appeal_text}</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
