import { Badge } from "@/components/ui/badge";
import { CONTRACT_STATUS_LABEL, type ContractStatus } from "../status";

const TONE: Record<ContractStatus, string> = {
  active: "border-info text-info",
  completed: "border-success text-success",
  cancelled: "border-input text-muted-foreground",
};

/** Status is always shown as text, never by color alone. */
export function ContractStatusBadge({ status }: { status: ContractStatus }) {
  return (
    <Badge variant="outline" className={TONE[status]}>
      {CONTRACT_STATUS_LABEL[status]}
    </Badge>
  );
}
