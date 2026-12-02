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
  in_progress: "border-info text-info",
  completed: "border-success text-success",
};

/** Status is always shown as text, never by color alone. */
export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return (
    <Badge variant="outline" className={PROJECT_TONE[status]}>
      {PROJECT_STATUS_LABEL[status]}
    </Badge>
  );
}

const PROPOSAL_TONE: Record<ProposalStatus, string> = {
  pending: "border-info text-info",
  shortlisted: "border-info text-info",
  accepted: "border-success text-success",
  rejected: "border-input text-muted-foreground",
  withdrawn: "border-input text-muted-foreground",
};

export function ProposalStatusBadge({ status }: { status: ProposalStatus }) {
  return (
    <Badge variant="outline" className={PROPOSAL_TONE[status]}>
      {PROPOSAL_STATUS_LABEL[status]}
    </Badge>
  );
}
