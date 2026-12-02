import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { requireStaff } from "@/features/identity/server/viewer";
import { listAudit } from "@/features/reports/server/queries";

export const metadata: Metadata = { title: "Auditoria", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default function AuditPage() {
  return (
    <PageShell title="Auditoria" description="Últimas ações registradas da moderação e das contratações." width="full">
      <Suspense fallback={<FormSkeleton fields={4} />}>
        <Audit />
      </Suspense>
    </PageShell>
  );
}

async function Audit() {
  await requireStaff("/admin/auditoria", ["administrator"]);
  const rows = await listAudit();

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        <Link href="/moderacao" className="text-primary-text underline underline-offset-4">
          Voltar à moderação
        </Link>
      </p>
      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">Nenhum registro ainda.</div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Registro de auditoria</caption>
            <thead className="bg-muted">
              <tr>
                <th scope="col" className="p-3">Quando</th>
                <th scope="col" className="p-3">Ação</th>
                <th scope="col" className="p-3">Alvo</th>
                <th scope="col" className="p-3">Quem</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-border">
                  <td className="p-3 whitespace-nowrap">{dateFormat.format(new Date(row.created_at))}</td>
                  <td className="p-3 font-medium">{row.action}</td>
                  <td className="p-3">
                    {row.target_type} <span className="text-muted-foreground">{row.target_id?.slice(0, 8)}</span>
                  </td>
                  <td className="p-3 text-muted-foreground">{row.actor_id?.slice(0, 8) ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
