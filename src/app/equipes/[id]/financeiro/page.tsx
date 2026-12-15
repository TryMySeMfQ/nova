import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { requireDeveloper } from "@/features/identity/server/viewer";
import { TeamFinanceExample } from "@/features/teams/components/team-finance-example";
import { getTeam } from "@/features/teams/server/queries";

export const metadata: Metadata = { title: "Financeiro da equipe (exemplo)", robots: { index: false } };

export default function TeamFinancePage({ params }: PageProps<"/equipes/[id]/financeiro">) {
  return (
    <Suspense
      fallback={
        <PageShell title="Financeiro da equipe" width="wide">
          <FormSkeleton fields={3} />
        </PageShell>
      }
    >
      <TeamFinance params={params} />
    </Suspense>
  );
}

async function TeamFinance({ params }: { params: PageProps<"/equipes/[id]/financeiro">["params"] }) {
  const { id } = await params;
  await requireDeveloper(`/equipes/${id}/financeiro`);
  // RLS returns the team only to its members. Finance is never public (D-86), so everyone else gets a 404.
  const detail = await getTeam(id);
  if (!detail) notFound();

  return (
    <PageShell
      title="Financeiro da equipe"
      description="Uma ilustração do que o financeiro da equipe poderá mostrar. Ainda não existe de verdade."
      width="wide"
      breadcrumbs={[
        { label: "Equipes", href: "/equipes" },
        { label: detail.team.name, href: `/equipes/${detail.team.id}` },
        { label: "Financeiro (exemplo)" },
      ]}
    >
      <Button asChild variant="outline" className="justify-self-start">
        <Link href={`/equipes/${detail.team.id}`}>← Voltar à equipe</Link>
      </Button>
      <TeamFinanceExample />
    </PageShell>
  );
}
