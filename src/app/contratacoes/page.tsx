import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ContractStatusBadge } from "@/features/contracts/components/contract-status-badge";
import { listMyContracts } from "@/features/contracts/server/queries";
import { requireViewer } from "@/features/identity/server/viewer";
import { formatRange } from "@/features/projects/money";

export const metadata: Metadata = { title: "Contratações", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" });

export default function ContractsPage() {
  return (
    <PageShell title="Contratações" description="Acompanhe os projetos contratados e confirme a conclusão." width="wide">
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <Contracts />
      </Suspense>
    </PageShell>
  );
}

async function Contracts() {
  const viewer = await requireViewer("/contratacoes");
  const contracts = await listMyContracts();

  if (contracts.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border p-8 text-center">
        <p className="font-medium">Nenhuma contratação ainda</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {viewer.role === "client"
            ? "Quando você aceitar uma proposta, a contratação aparece aqui."
            : "Quando um contratante aceitar uma proposta sua, a contratação aparece aqui."}
        </p>
        <Button asChild className="mt-4">
          <Link href={viewer.role === "client" ? "/meus-projetos" : "/projetos"}>
            {viewer.role === "client" ? "Ver meus projetos" : "Ver projetos"}
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <ul className="grid gap-4">
      {contracts.map((contract) => {
        const terms = contract.terms_snapshot;
        const counterpart =
          viewer.role === "client"
            ? contract.participants.map((p) => p.developer?.display_name).filter(Boolean).join(", ")
            : contract.client?.display_name;
        const mineConfirmed = viewer.role === "client" ? contract.client_confirmed_at : contract.developer_confirmed_at;
        return (
          <li key={contract.id} className="grid gap-2 rounded-xl border border-border p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-medium">
                <Link href={`/contratacoes/${contract.id}`} className="underline-offset-4 hover:underline">
                  {terms.project_title}
                </Link>
              </h2>
              <ContractStatusBadge status={contract.status} />
            </div>
            <p className="text-sm text-muted-foreground">
              {viewer.role === "client" ? "Desenvolvedor" : "Contratante"}: {counterpart || "não informado"} · Desde{" "}
              {dateFormat.format(new Date(contract.created_at))} ·{" "}
              {formatRange(terms.remuneration_min_cents, terms.remuneration_max_cents)}
            </p>
            {contract.status === "active" ? (
              <div>
                <Badge variant="outline" className={mineConfirmed ? "border-success text-success" : "border-input text-muted-foreground"}>
                  {mineConfirmed ? "Você já confirmou a conclusão" : "Aguardando sua confirmação de conclusão"}
                </Badge>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
