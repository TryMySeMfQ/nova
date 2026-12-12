import type { Metadata } from "next";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { requireViewer } from "@/features/identity/server/viewer";
import { appealMeasureAction } from "@/features/measures/actions";
import { AppealMeasureForm } from "@/features/measures/components/measure-forms";
import { listMyMeasures } from "@/features/measures/server/queries";
import { MEASURE_TYPE_LABEL } from "@/features/measures/schemas";

export const metadata: Metadata = { title: "Medidas recebidas", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default function MyMeasuresPage() {
  return (
    <PageShell
      title="Medidas recebidas"
      description="Orientações, advertências ou restrições que a moderação aplicou à sua conta. Você pode contestar cada uma."
      width="wide"
    >
      <Suspense fallback={<FormSkeleton fields={2} />}>
        <MyMeasures />
      </Suspense>
    </PageShell>
  );
}

async function MyMeasures() {
  await requireViewer("/conta/medidas");
  const measures = await listMyMeasures();

  if (measures.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border p-8 text-center">
        <p className="font-medium">Nenhuma medida aplicada à sua conta</p>
      </div>
    );
  }

  return (
    <ul className="grid gap-4">
      {measures.map((measure) => (
        <li key={measure.id} className="grid gap-3 panel p-5">
          <div className="grid gap-1">
            <p className="font-medium">{MEASURE_TYPE_LABEL[measure.measure_type]}</p>
            <p className="text-sm text-muted-foreground">
              Em {dateFormat.format(new Date(measure.created_at))}
              {measure.expires_at ? ` · até ${dateFormat.format(new Date(measure.expires_at))}` : null}
            </p>
          </div>
          <p className="text-sm">{measure.justification}</p>
          {measure.evidence ? <p className="text-sm text-muted-foreground">Evidências: {measure.evidence}</p> : null}
          {measure.appeal_text ? (
            <p className="text-sm text-muted-foreground">Sua contestação: {measure.appeal_text}</p>
          ) : (
            <AppealMeasureForm action={appealMeasureAction.bind(null, measure.id)} />
          )}
        </li>
      ))}
    </ul>
  );
}
