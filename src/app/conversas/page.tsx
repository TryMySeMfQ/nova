import { MessagesSquare } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { Avatar } from "@/components/layout/avatar";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { listTime } from "@/features/chat/format";
import { lastMessagesByConversation, listMyConversations } from "@/features/chat/server/queries";
import { requireViewer } from "@/features/identity/server/viewer";
import { ProposalStatusBadge } from "@/features/projects/components/status-badge";

export const metadata: Metadata = { title: "Conversas", robots: { index: false } };

export default function ConversationsPage({ searchParams }: PageProps<"/conversas">) {
  return (
    <PageShell
      title="Conversas"
      description="Converse com quem está do outro lado de uma proposta: tire dúvidas e combine os detalhes."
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
  const latest = await lastMessagesByConversation(conversations.map((conversation) => conversation.id));
  const isClient = viewer.role === "client";

  return (
    <div className="grid gap-6">
      {erro ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>Não foi possível abrir a conversa. A proposta pode não estar mais ativa.</AlertDescription>
        </Alert>
      ) : null}
      {conversations.length === 0 ? (
        <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed border-border p-10 text-center">
          <MessagesSquare aria-hidden="true" className="size-10 text-muted-foreground" />
          <p className="font-heading text-xl font-semibold">Nenhuma conversa ainda</p>
          <p className="max-w-md text-muted-foreground">
            {isClient
              ? "Quando um desenvolvedor enviar uma proposta, você pode conversar com ele direto na página do projeto."
              : "Depois de enviar uma proposta, você pode conversar com o contratante direto na página da proposta."}
          </p>
          <Button asChild>
            <Link href={isClient ? "/meus-projetos" : "/minhas-propostas"}>{isClient ? "Ver meus projetos" : "Ver minhas propostas"}</Link>
          </Button>
        </div>
      ) : (
        <ul className="grid gap-3">
          {conversations.map((conversation) => {
            const peer = isClient ? conversation.developer : conversation.client;
            const name = peer?.display_name ?? "Conversa";
            const last = latest.get(conversation.id);
            return (
              <li key={conversation.id} className="relative flex items-center gap-4 panel p-4 transition-colors focus-within:ring-3 focus-within:ring-ring/50 hover:border-primary">
                <Avatar name={name} className="size-12 text-lg" />
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <Link href={`/conversas/${conversation.id}`} className="truncate font-medium outline-none after:absolute after:inset-0">
                      {name}
                    </Link>
                    <span className="shrink-0 text-xs text-muted-foreground">{listTime(last?.created_at ?? conversation.created_at)}</span>
                  </div>
                  <p className="truncate text-sm text-muted-foreground">{conversation.proposal?.project?.title ?? "Projeto"}</p>
                  <p className="truncate text-sm">
                    {last ? (
                      <>
                        {last.sender_id === viewer.id ? <span className="text-muted-foreground">Você: </span> : null}
                        {last.body}
                      </>
                    ) : (
                      <span className="text-muted-foreground">Nenhuma mensagem ainda. Diga olá!</span>
                    )}
                  </p>
                </div>
                {conversation.proposal ? <ProposalStatusBadge status={conversation.proposal.status} /> : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
