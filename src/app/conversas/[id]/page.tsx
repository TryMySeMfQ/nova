import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BodyForm } from "@/components/form/body-form";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { sendMessageAction } from "@/features/chat/actions";
import { getConversation } from "@/features/chat/server/queries";
import { requireViewer } from "@/features/identity/server/viewer";
import { ACTIVE_PROPOSAL } from "@/features/projects/status";
import { createReportAction } from "@/features/reports/actions";
import { ReportButton } from "@/features/reports/components/report-forms";

export const metadata: Metadata = { title: "Conversa", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default function ConversationPage({ params }: PageProps<"/conversas/[id]">) {
  return (
    <PageShell title="Conversa" width="wide">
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

  const peer = viewer.id === conversation.client_id ? conversation.developer : conversation.client;
  const names = new Map<string, string>([
    [conversation.client_id, conversation.client?.display_name ?? "Contratante"],
    [conversation.developer_id, conversation.developer?.display_name ?? "Desenvolvedor"],
  ]);
  const open = conversation.proposal ? ACTIVE_PROPOSAL.includes(conversation.proposal.status) : false;

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h2 className="text-2xl font-semibold">{peer?.display_name ?? "Conversa"}</h2>
        {conversation.proposal?.project ? (
          <p className="text-sm text-muted-foreground">
            Sobre o projeto{" "}
            <Link href={`/projetos/${conversation.proposal.project.id}`} className="underline underline-offset-4">
              {conversation.proposal.project.title}
            </Link>
          </p>
        ) : null}
      </div>

      <Alert role="note">
        <AlertDescription>
          Conversa privada entre vocês dois. A Nova não processa pagamentos: nunca envie dinheiro, senhas ou dados de cartão
          por aqui. A moderação só lê uma conversa se uma mensagem for denunciada, e esse acesso fica registrado.
        </AlertDescription>
      </Alert>

      <section aria-label="Mensagens" className="grid gap-3">
        {messages.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-muted-foreground">
            Nenhuma mensagem ainda. Comece a conversa abaixo.
          </p>
        ) : (
          <ul className="grid gap-3">
            {messages.map((message) => {
              const mine = message.sender_id === viewer.id;
              return (
                <li
                  key={message.id}
                  className={`grid max-w-[85%] gap-1 rounded-xl border border-border p-4 ${mine ? "justify-self-end bg-muted" : ""}`}
                >
                  <p className="text-sm text-muted-foreground">
                    {mine ? "Você" : (names.get(message.sender_id) ?? "Participante")} ·{" "}
                    {dateFormat.format(new Date(message.created_at))}
                  </p>
                  <p className="whitespace-pre-line">{message.body}</p>
                  {mine ? null : (
                    <ReportButton action={createReportAction.bind(null, "message", message.id)} label="Denunciar mensagem" id={`report-${message.id}`} />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {open ? (
        <BodyForm
          action={sendMessageAction.bind(null, conversation.id)}
          label="Sua mensagem"
          submitLabel="Enviar"
          pendingLabel="Enviando…"
          maxLength={2000}
          rows={4}
        />
      ) : (
        <Alert role="status">
          <AlertDescription>Esta conversa está encerrada porque a proposta não está mais ativa.</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
