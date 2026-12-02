export type ContractStatus = "active" | "completed" | "cancelled";

export const CONTRACT_STATUS_LABEL: Record<ContractStatus, string> = {
  active: "Em andamento",
  completed: "Concluída",
  cancelled: "Cancelada",
};
