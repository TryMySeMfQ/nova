import { Badge } from "@/components/ui/badge";
import {
  PROJECT_STATUS_LABEL,
  PROPOSAL_STATUS_LABEL,
  type ProjectStatus,
  type ProposalStatus,
} from "../status";

const PROJECT_TONE: Record<ProjectStatus, string> = {
  draft: "border-input text-muted-foreground",
  in_review: "border-info text-info",
  published: "border-success text-success",
  rejected: "border-destructive text-destructive",
  closed: "border-input text-muted-foreground",
  cancelled: "border-input text-muted-foreground",
};

/** Status is always shown as text, never by color alone. */
export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return (
    <Badge variant="outline" className={PROJECT_TONE[status]}>
      {PROJECT_STATUS_LABEL[status]}
    </Badge>
  );
}

export function ProposalStatusBadge({ status }: { status: ProposalStatus }) {
  return (
    <Badge variant="outline" className={status === "pending" ? "border-info text-info" : "border-input text-muted-foreground"}>
      {PROPOSAL_STATUS_LABEL[status]}
    </Badge>
  );
}
