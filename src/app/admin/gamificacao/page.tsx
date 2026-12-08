import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ConfirmActionForm } from "@/components/form/confirm-action-form";
import { FormSkeleton } from "@/components/layout/form-skeleton";
import { PageShell } from "@/components/layout/page-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireStaff } from "@/features/identity/server/viewer";
import { uuidSchema } from "@/features/projects/schemas";
import {
  createChallengeAction,
  endChallengeAction,
  freezeGamificationAction,
  reverseXpEventAction,
  unfreezeGamificationAction,
} from "@/features/gamification/actions";
import { ChallengeForm } from "@/features/gamification/components/challenge-form";
import { ReasonForm } from "@/features/gamification/components/reason-form";
import { BRAZIL_TIME_ZONE, CONDITION_LABEL } from "@/features/gamification/constants";
import {
  getUserDisplayName,
  getUserFreeze,
  listAllChallenges,
  listUserXpEvents,
} from "@/features/gamification/server/queries";

export const metadata: Metadata = { title: "Gamificação (admin)", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: BRAZIL_TIME_ZONE,
});

const PHASE_LABEL = { scheduled: "Agendado", running: "Em andamento", ended: "Encerrado" } as const;

const KIND_LABEL: Record<string, string> = {
  profile_complete: "Perfil completo",
  first_proposal: "Primeira proposta",
  proposal_accepted: "Proposta aceita",
  contract_completed: "Contratação concluída",
  review_received: "Avaliação recebida",
  team_joined: "Entrada em equipe",
  challenge: "Desafio concluído",
};

export default function GamificationAdminPage({ searchParams }: PageProps<"/admin/gamificacao">) {
  return (
    <PageShell title="Gamificação" description="Desafios com prazo, estorno de XP e congelamento de contas." width="full">
      <Suspense fallback={<FormSkeleton fields={4} />}>
        <GamificationAdmin searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function GamificationAdmin({ searchParams }: { searchParams: PageProps<"/admin/gamificacao">["searchParams"] }) {
  await requireStaff("/admin/gamificacao", ["administrator"]);
  const query = await searchParams;
  const userParam = typeof query.user === "string" ? query.user.trim() : "";
  const challenges = await listAllChallenges();

  return (
    <div className="grid gap-10">
      <p className="text-sm text-muted-foreground">
        <Link href="/moderacao" className="text-primary-text underline underline-offset-4">
          Voltar à moderação
        </Link>
      </p>

      <section aria-labelledby="novo-desafio" className="grid max-w-xl gap-4">
        <h2 id="novo-desafio" className="text-lg font-medium">
          Novo desafio
        </h2>
        <ChallengeForm action={createChallengeAction} />
      </section>

      <section aria-labelledby="desafios-lista" className="grid gap-3">
        <h2 id="desafios-lista" className="text-lg font-medium">
          Desafios
        </h2>
        {challenges.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">Nenhum desafio criado.</p>
        ) : (
          <ul className="grid gap-3">
            {challenges.map((challenge) => {
              const status = PHASE_LABEL[challenge.phase];
              return (
                <li key={challenge.id} className="grid gap-2 rounded-xl border border-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-medium">{challenge.title}</h3>
                    <Badge variant="outline">{status}</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {CONDITION_LABEL[challenge.condition_kind]}: meta {challenge.target} · bônus {challenge.reward_xp} XP ·{" "}
                    {dateFormat.format(new Date(challenge.starts_at))} a {dateFormat.format(new Date(challenge.ends_at))}
                  </p>
                  {challenge.phase === "ended" ? null : (
                    <div className="max-w-xs">
                      <ConfirmActionForm
                        action={endChallengeAction.bind(null, challenge.id)}
                        label={challenge.phase === "scheduled" ? "Excluir desafio agendado" : "Encerrar agora"}
                        pendingLabel="Salvando…"
                        confirmMessage={challenge.phase === "scheduled" ? "Excluir este desafio agendado?" : "Encerrar este desafio agora?"}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="conta" className="grid gap-4">
        <h2 id="conta" className="text-lg font-medium">
          Conta: estornar XP ou congelar
        </h2>
        <form action="/admin/gamificacao" method="get" className="flex flex-wrap items-end gap-3">
          <div className="grid gap-2">
            <Label htmlFor="user">ID da conta (UUID)</Label>
            <Input id="user" name="user" defaultValue={userParam} className="w-80 max-w-full" autoComplete="off" />
          </div>
          <Button type="submit" variant="outline">
            Buscar
          </Button>
        </form>
        {userParam ? <AccountPanel userId={userParam} /> : null}
      </section>
    </div>
  );
}

async function AccountPanel({ userId }: { userId: string }) {
  if (!uuidSchema.safeParse(userId).success) {
    return (
      <p role="alert" className="text-sm text-destructive">
        Informe um ID válido (UUID).
      </p>
    );
  }
  const [name, events, freeze] = await Promise.all([getUserDisplayName(userId), listUserXpEvents(userId), getUserFreeze(userId)]);
  if (!name) {
    return <p role="alert" className="text-sm text-destructive">Não encontramos essa conta.</p>;
  }

  return (
    <div className="grid gap-4">
      <p>
        <strong>{name}</strong>{" "}
        {freeze ? <Badge variant="outline" className="border-destructive text-destructive">Congelada</Badge> : null}
      </p>

      {freeze ? (
        <div className="grid max-w-md gap-2">
          <p className="text-sm text-muted-foreground">Motivo do congelamento: {freeze.reason}</p>
          <ConfirmActionForm
            action={unfreezeGamificationAction.bind(null, userId)}
            label="Descongelar conta"
            pendingLabel="Salvando…"
            confirmMessage="Descongelar esta conta? O progresso volta a ser recalculado."
          />
        </div>
      ) : (
        <div className="max-w-md">
          <ReasonForm
            action={freezeGamificationAction.bind(null, userId)}
            label="Congelar conta"
            pendingLabel="Congelando…"
            confirmMessage="Congelar a gamificação desta conta? Ela deixa de ganhar e perder XP."
          />
        </div>
      )}

      {events.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">Esta conta ainda não tem eventos de XP.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Eventos de XP da conta</caption>
            <thead className="bg-muted">
              <tr>
                <th scope="col" className="p-3">Quando</th>
                <th scope="col" className="p-3">Evento</th>
                <th scope="col" className="p-3">XP</th>
                <th scope="col" className="p-3">Situação</th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id} className="border-t border-border align-top">
                  <td className="p-3 whitespace-nowrap">{dateFormat.format(new Date(event.created_at))}</td>
                  <td className="p-3 font-medium">{KIND_LABEL[event.kind] ?? event.kind}</td>
                  <td className="p-3">{event.points}</td>
                  <td className="p-3">
                    {event.reversed_at ? (
                      <span className="text-muted-foreground">
                        Estornado{event.reversed_reason ? `: ${event.reversed_reason === "fact_no_longer_valid" ? "o fato deixou de valer" : event.reversed_reason}` : ""}
                      </span>
                    ) : (
                      <ReasonForm
                        action={reverseXpEventAction.bind(null, event.id)}
                        label="Estornar"
                        pendingLabel="Estornando…"
                        confirmMessage="Estornar este XP? A ação fica registrada na auditoria."
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
