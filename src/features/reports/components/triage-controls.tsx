import { ConfirmActionForm } from "@/components/form/confirm-action-form";
import { setReportTriageAction } from "../actions";
import { REPORT_TRIAGES, REPORT_TRIAGE_LABEL, type ReportTriage } from "../schemas";

/**
 * Staff move an OPEN report through the intermediate statuses (issue #16, D-111). It is informational: nothing is
 * sent to the reporter and the report stays open until the decision below. Every change is audited.
 */
export function TriageControls({ reportId, current }: { reportId: string; current: ReportTriage | null }) {
  const options: { value: ReportTriage | null; label: string }[] = [
    { value: null, label: "Pendente" },
    ...REPORT_TRIAGES.map((value) => ({ value, label: REPORT_TRIAGE_LABEL[value] })),
  ];
  return (
    <section className="grid gap-3 panel p-5" aria-labelledby="situacao">
      <h2 id="situacao" className="text-lg font-semibold">
        Situação da análise
      </h2>
      <p className="text-sm text-muted-foreground">
        Só organiza a fila: não encerra a denúncia, não avisa quem denunciou e não muda a decisão final. Cada mudança fica
        na auditoria.
      </p>
      <ul className="flex flex-wrap gap-3">
        {options.map((option) => {
          const isCurrent = option.value === current;
          return (
            <li key={option.label}>
              {isCurrent ? (
                <span aria-current="true" className="inline-flex h-8 items-center rounded-lg border border-primary px-3 text-sm font-medium">
                  {option.label} (atual)
                </span>
              ) : (
                <ConfirmActionForm
                  action={setReportTriageAction.bind(null, reportId, option.value)}
                  label={option.label}
                  pendingLabel="Salvando…"
                  ariaLabel={`Mudar a situação para ${option.label}`}
                />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
