import type { Metadata } from "next";
import { Suspense } from "react";
import { ConfirmActionForm } from "@/components/form/confirm-action-form";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Badge } from "@/components/ui/badge";
import { requireStaff } from "@/features/identity/server/viewer";
import { grantStaffAction, revokeStaffAction } from "@/features/staff/actions";
import { GrantStaffForm } from "@/features/staff/components/grant-staff-form";
import { listStaff } from "@/features/staff/server/queries";

export const metadata: Metadata = { title: "Equipe de staff", robots: { index: false } };

const ROLE_LABEL = { moderator: "Moderador", administrator: "Administrador" } as const;

export default function StaffAdminPage() {
  return (
    <PageShell
      title="Equipe de staff"
      description="Quem pode moderar a Nova. Todo acesso exige verificação em duas etapas."
      width="wide"
    >
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <StaffAdmin />
      </Suspense>
    </PageShell>
  );
}

async function StaffAdmin() {
  const viewer = await requireStaff("/admin/equipe", ["administrator"]);
  const staff = await listStaff();

  return (
    <div className="grid gap-10">
      <section aria-labelledby="atuais" className="grid gap-4">
        <h2 id="atuais" className="text-xl font-semibold">
          Pessoas com acesso
        </h2>
        <ul className="grid gap-3">
          {staff.map((member) => (
            <li key={member.user_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4">
              <div className="grid gap-1">
                <span className="font-medium">{member.display_name ?? "Sem nome"}</span>
                <span className="text-sm text-muted-foreground">{member.email}</span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Badge variant="outline">{ROLE_LABEL[member.role]}</Badge>
                {member.user_id !== viewer.id ? (
                  <ConfirmActionForm
                    action={revokeStaffAction.bind(null, member.user_id)}
                    label="Remover acesso"
                    pendingLabel="Removendo…"
                    confirmMessage={`Remover o acesso de ${member.email}?`}
                  />
                ) : (
                  <span className="text-sm text-muted-foreground">Você</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="conceder" className="grid gap-4">
        <h2 id="conceder" className="text-xl font-semibold">
          Conceder acesso
        </h2>
        <GrantStaffForm action={grantStaffAction} />
      </section>
    </div>
  );
}
