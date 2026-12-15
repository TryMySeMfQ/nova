import { Badge } from "@/components/ui/badge";
import { isUrgentReport, reportStatusLabel, type ReportReason, type ReportTriage } from "../schemas";

type Props = { status: "open" | "resolved" | "dismissed"; reason: ReportReason; triage: ReportTriage | null };

/**
 * The status of a report for the staff (issue #16, D-111): the D-51 status or, while open, the triage, plus an
 * "Urgente" tag derived from the reason. The tag is text, not only colour.
 */
export function ReportStatusBadges({ status, reason, triage }: Props) {
  return (
    <span className="flex flex-wrap items-center gap-2">
      {isUrgentReport({ status, reason }) ? <Badge variant="destructive">Urgente</Badge> : null}
      <Badge variant={status === "open" ? "default" : "secondary"}>{reportStatusLabel({ status, triage })}</Badge>
    </span>
  );
}
