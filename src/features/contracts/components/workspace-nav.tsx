import Link from "next/link";
import { Calendar, FolderOpen, KanbanSquare, MessageSquare } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const ITEMS = [
  { key: "tarefas", icon: KanbanSquare, label: "Tarefas" },
  { key: "chat", icon: MessageSquare, label: "Chat" },
  { key: "arquivos", icon: FolderOpen, label: "Arquivos" },
  { key: "calendario", icon: Calendar, label: "Calendário" },
] as const;

type WorkspaceKey = (typeof ITEMS)[number]["key"];

/**
 * Shared entry point for the contract's workspace (issue #12). Only "Tarefas" is implemented
 * (D-106); the rest mirror the same "Em breve" placeholder already used in /equipes.
 */
export function ContractWorkspaceNav({
  contractId,
  active,
  taskSummary,
}: {
  contractId: string;
  /** The tab the current page is on, if any (none on the contract summary page). */
  active?: WorkspaceKey;
  /** Short status next to "Tarefas", e.g. "2 abertas". */
  taskSummary?: string;
}) {
  return (
    <nav aria-label="Workspace da contratação" className="flex flex-wrap gap-2">
      {ITEMS.map(({ key, icon: Icon, label }) => {
        if (key !== "tarefas") {
          return (
            <span
              key={key}
              className="flex items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-sm text-muted-foreground"
            >
              <Icon aria-hidden="true" className="size-4" />
              {label}
              <Badge variant="outline">Em breve</Badge>
            </span>
          );
        }
        const isActive = key === active;
        return (
          <Link
            key={key}
            href={`/contratacoes/${contractId}/tarefas`}
            aria-current={isActive ? "page" : undefined}
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
              isActive ? "border-input bg-muted font-medium" : "border-input bg-card hover:bg-muted"
            }`}
          >
            <Icon aria-hidden="true" className="size-4" />
            {label}
            {taskSummary ? <span className="text-xs text-muted-foreground">({taskSummary})</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
