import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ConfirmActionForm } from "@/components/form/confirm-action-form";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { InteractionList, InteractionRow } from "@/components/layout/interaction-list";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { requireDeveloper } from "@/features/identity/server/viewer";
import { respondToProjectInvitationAction } from "@/features/marketplace/actions";
import { INVITATION_STATUS_LABELS } from "@/features/marketplace/invitations";
import { listMyProjectInvitations } from "@/features/marketplace/server/queries";

export const metadata: Metadata = { title: "Convites para projetos", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" });

export default function InvitationsPage() {
  return (
    <PageShell
      title="Convites para projetos"
      description="Empresas que convidaram você, ou uma equipe que você lidera, a considerar um projeto. Aceitar não cria contrato nem proposta: você decide depois se envia uma proposta."
      width="wide"
    >
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <Invitations />
      </Suspense>
    </PageShell>
  );
}

async function Invitations() {
  await requireDeveloper("/convites");
  const invitations = await listMyProjectInvitations();
  if (!invitations) {
    return (
      <Alert variant="destructive" role="alert">
        <AlertDescription>Não foi possível carregar os convites agora. Tente novamente em instantes.</AlertDescription>
      </Alert>
    );
  }
  if (invitations.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border p-8 text-center">
        <p className="font-medium">Nenhum convite por enquanto</p>
        <p className="mt-1 text-sm text-muted-foreground">Quando uma empresa convidar você para um projeto, ele aparece aqui. Perfil público e disponibilidade atualizados ajudam a ser encontrado.</p>
      </div>
    );
  }
  return (
    <InteractionList>
      {invitations.map((invitation) => {
        const open = invitation.project_status === "published";
        return (
          <InteractionRow
            key={invitation.id}
            title={invitation.project_title}
            titleHref={`/projetos/${invitation.project_id}`}
            badge={
              <Badge variant={invitation.status === "pending" ? "default" : "secondary"}>
                {INVITATION_STATUS_LABELS[invitation.status]}
              </Badge>
            }
            meta={
              <>
                {invitation.company_name} convidou{" "}
                {invitation.target_kind === "team" ? `a equipe ${invitation.team_name}` : "você"} em{" "}
                {dateFormat.format(new Date(invitation.created_at))}.
              </>
            }
            body={invitation.message}
            note={
              invitation.status === "pending" && !open ? (
                <p className="text-sm text-muted-foreground">Este projeto não está mais recebendo propostas.</p>
              ) : invitation.status === "accepted" && open ? (
                <Link
                  href={`/projetos/${invitation.project_id}`}
                  className="w-fit text-sm text-primary-text underline underline-offset-4"
                >
                  Ver o projeto e enviar proposta
                </Link>
              ) : null
            }
            actions={
              invitation.status === "pending" ? (
                <>
                  <ConfirmActionForm
                    action={respondToProjectInvitationAction.bind(null, invitation.id, true)}
                    label="Aceitar"
                    pendingLabel="Aceitando…"
                    variant="default"
                    ariaLabel={`Aceitar convite: ${invitation.project_title}`}
                  />
                  <ConfirmActionForm
                    action={respondToProjectInvitationAction.bind(null, invitation.id, false)}
                    label="Recusar"
                    pendingLabel="Recusando…"
                    ariaLabel={`Recusar convite: ${invitation.project_title}`}
                  />
                </>
              ) : null
            }
          />
        );
      })}
    </InteractionList>
  );
}
