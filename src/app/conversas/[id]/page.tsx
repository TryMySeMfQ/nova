import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment, Suspense } from "react";
import { Avatar } from "@/components/layout/avatar";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { sendMessageAction } from "@/features/chat/actions";
import { MessageComposer } from "@/features/chat/components/message-composer";
import { ScrollToEnd } from "@/features/chat/components/scroll-to-end";
import { dayLabel, messageTime, sameDay } from "@/features/chat/format";
import { getConversation } from "@/features/chat/server/queries";
import { requireViewer } from "@/features/identity/server/viewer";
import { ProposalStatusBadge } from "@/features/projects/components/status-badge";
import { ACTIVE_PROPOSAL } from "@/features/projects/status";
import { createReportAction } from "@/features/reports/actions";
import { ReportButton } from "@/features/reports/components/report-forms";

export const metadata: Metadata = { title: "Conversa", robots: { index: false } };

const FIRST_MESSAGES = {
  client: [
    "Olá! Gostei da sua proposta. Pode me contar mais sobre como você faria?",
    "Olá! Qual seria o prazo para entregar?",
    "Olá! Você já fez algo parecido antes?",
  ],
  developer: [
    "Olá! Li a descrição do projeto e fiquei com uma dúvida.",
    "Olá! Posso começar assim que combinarmos os detalhes.",
    "Olá! Você tem alguma referência do que imagina?",
  ],
};

export default function ConversationPage({ params }: PageProps<"/conversas/[id]">) {
  return (
    <PageShell breadcrumbs={[{ label: "Conversas", href: "/conversas" }, { label: "Conversa" }]} title="Conversa" width="wide">
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <Conversation params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Conversation({ params }: { params: PageProps<"/conversas/[id]">["params"] }) {
  const { id } = await params;
  const viewer = await requireViewer(`/conversas/${id}`);
  const detail = await getConversation(id);
  // RLS returns the conversation only to the two parties.
  if (!detail) notFound();
  const { conversation, messages } = detail;

  const isClient = viewer.id === conversation.client_id;
  const peer = isClient ? conversation.developer : conversation.client;
  const peerName = peer?.display_name ?? "Conversa";
  const open = conversation.proposal ? ACTIVE_PROPOSAL.includes(conversation.proposal.status) : false;

  return (
    <div className="grid gap-6">
      <Link href="/conversas" className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
        <ArrowLeft aria-hidden="true" className="size-4" />
        Todas as conversas
      </Link>

      <div className="flex flex-wrap items-center gap-4 panel p-4">
        <Avatar name={peerName} className="size-14 text-xl" />
        <div className="grid min-w-0 flex-1 gap-1">
          <h2 className="font-heading text-2xl font-semibold">{peerName}</h2>
          {conversation.proposal?.project ? (
            <p className="text-sm text-muted-foreground">
              Sobre o projeto{" "}
              <Link href={`/projetos/${conversation.proposal.project.id}`} className="underline underline-offset-4">
                {conversation.proposal.project.title}
              </Link>
            </p>
          ) : null}
        </div>
        {conversation.proposal ? <ProposalStatusBadge status={conversation.proposal.status} /> : null}
      </div>

      <details className="rounded-xl border border-border px-4 py-3 text-sm text-muted-foreground">
        <summary className="cursor-pointer font-medium text-foreground">Conversa privada. Nunca envie dinheiro, senhas ou dados de cartão.</summary>
        <p className="mt-2">
          A Nova não processa pagamentos: o acordo financeiro é feito entre vocês, fora daqui. A moderação só lê uma conversa se uma
          mensagem for denunciada, e esse acesso fica registrado.
        </p>
      </details>

      <section aria-label="Mensagens" className="grid gap-4">
        {messages.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-muted-foreground">
            Nenhuma mensagem ainda. Comece a conversa abaixo.
          </p>
        ) : (
          <ul className="grid gap-3">
            {messages.map((message, index) => {
              const mine = message.sender_id === viewer.id;
              const newDay = index === 0 || !sameDay(messages[index - 1].created_at, message.created_at);
              return (
                <Fragment key={message.id}>
                  {newDay ? (
                    <li className="grid justify-items-center py-1">
                      <span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">{dayLabel(message.created_at)}</span>
                    </li>
                  ) : null}
                  <li className={`flex items-end gap-2 ${mine ? "justify-end" : ""}`}>
                    {mine ? null : <Avatar name={peerName} className="size-8 text-xs" />}
                    <div className={`grid max-w-[85%] gap-1 sm:max-w-[70%] ${mine ? "justify-items-end" : ""}`}>
                      <div
                        className={`rounded-2xl border px-4 py-2.5 ${
                          mine ? "rounded-br-md border-primary/40 bg-primary/20" : "rounded-bl-md border-border bg-card"
                        }`}
                      >
                        <p className="whitespace-pre-line [overflow-wrap:anywhere]">{message.body}</p>
                      </div>
                      <p className="px-1 text-xs text-muted-foreground">
                        <span className="sr-only">{mine ? "Você" : peerName}, </span>
                        {messageTime(message.created_at)}
                      </p>
                      {mine ? null : (
                        <ReportButton action={createReportAction.bind(null, "message", message.id)} label="Denunciar mensagem" id={`report-${message.id}`} />
                      )}
                    </div>
                  </li>
                </Fragment>
              );
            })}
          </ul>
        )}
        <ScrollToEnd trigger={messages.length} />
      </section>

      <div className="sticky bottom-0 -mx-1 border-t border-border bg-background/90 px-1 pt-4 pb-4 backdrop-blur">
        {open ? (
          <MessageComposer
            action={sendMessageAction.bind(null, conversation.id)}
            maxLength={2000}
            suggestions={messages.length === 0 ? FIRST_MESSAGES[isClient ? "client" : "developer"] : []}
          />
        ) : (
          <Alert role="status">
            <AlertDescription>Esta conversa está encerrada porque a proposta não está mais ativa.</AlertDescription>
          </Alert>
        )}
      </div>
    </div>
  );
}
