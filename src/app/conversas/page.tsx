import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { listMyConversations } from "@/features/chat/server/queries";
import { requireViewer } from "@/features/identity/server/viewer";
import { PROPOSAL_STATUS_LABEL } from "@/features/projects/status";

export const metadata: Metadata = { title: "Conversas", robots: { index: false } };

export default function ConversationsPage({ searchParams }: PageProps<"/conversas">) {
  return (
    <PageShell
      title="Conversas"
      description="Conversas privadas entre contratante e desenvolvedor, sempre ligadas a uma proposta."
      width="wide"
    >
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <Conversations searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Conversations({ searchParams }: { searchParams: PageProps<"/conversas">["searchParams"] }) {
  const viewer = await requireViewer("/conversas");
  const [{ erro }, conversations] = await Promise.all([searchParams, listMyConversations()]);

  return (
    <div className="grid gap-6">
      {erro ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>Não foi possível abrir a conversa. A proposta pode não estar mais ativa.</AlertDescription>
        </Alert>
      ) : null}
      {conversations.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <p className="font-medium">Nenhuma conversa ainda</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {viewer.role === "client"
              ? "Abra uma conversa a partir de uma proposta recebida."
              : "Abra uma conversa a partir de uma proposta que você enviou."}
          </p>
        </div>
      ) : (
        <ul className="grid gap-3">
          {conversations.map((conversation) => {
            const peer = viewer.role === "client" ? conversation.developer : conversation.client;
            return (
              <li key={conversation.id} className="grid gap-1 rounded-xl border border-border p-5">
                <Link href={`/conversas/${conversation.id}`} className="text-lg font-medium underline-offset-4 hover:underline">
                  {peer?.display_name ?? "Conversa"}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {conversation.proposal?.project?.title ?? "Projeto"}
                  {conversation.proposal ? ` · Proposta: ${PROPOSAL_STATUS_LABEL[conversation.proposal.status]}` : null}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
