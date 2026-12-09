import Link from "next/link";
import { redirect } from "next/navigation";
import { ConfirmActionForm } from "@/components/form/confirm-action-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DeveloperCard } from "@/features/skills/components/developer-card";
import { DeveloperFilter } from "@/features/skills/components/developer-filter";
import {
  DEVELOPERS_PAGE_SIZE,
  MAX_FILTER_TAGS,
  parsePage,
  parseTagFilter,
  searchHref,
} from "@/features/skills/filter";
import { listSkillCatalog } from "@/features/skills/server/queries";
import { searchDevelopersForTeam, type InviteState } from "@/features/skills/server/search";
import { inviteToTeamByProfileAction } from "../actions";

type Params = Record<string, string | string[] | undefined>;

const ANCHOR = "#buscar";

const joinNames = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`;

const STATE_LABEL: Record<Exclude<InviteState, "available">, string> = {
  member: "Já é integrante da equipe.",
  invited: "Convite pendente.",
};

/**
 * Finds developers by skill and lets the leader invite them (D-79). Render it only for the
 * leader; the database refuses anyone else anyway. `full` means members plus pending invitations
 * already reach the limit of 10 (D-44).
 */
export async function TeamCandidates({
  teamId,
  searchParams,
  full,
}: {
  teamId: string;
  searchParams: Params;
  full: boolean;
}) {
  const base = `/equipes/${teamId}`;
  const catalog = await listSkillCatalog();
  if (!catalog || catalog.length === 0) {
    return (
      <Alert variant="destructive" role="alert">
        <AlertDescription>Não foi possível carregar as habilidades agora. Tente novamente em instantes.</AlertDescription>
      </Alert>
    );
  }

  const { slugs, unknown, truncated } = parseTagFilter(searchParams.tag, catalog);
  const page = parsePage(searchParams.page);
  const filter = (
    <DeveloperFilter
      catalog={catalog}
      selected={slugs}
      action={`${base}${ANCHOR}`}
      clearHref={`${base}${ANCHOR}`}
      ariaLabel="Buscar desenvolvedores por habilidade para convidar"
    />
  );

  // Without a tag there is nothing to search: this is a targeted search, not a full listing.
  if (slugs.length === 0) {
    return (
      <div className="grid gap-4">
        {filter}
        <p role="status" className="text-sm text-muted-foreground">
          Escolha uma ou mais habilidades para ver quem pode ser convidado. Para ver todos os perfis públicos, use a{" "}
          <Link href="/desenvolvedores" className="text-primary-text underline underline-offset-4">
            lista de desenvolvedores
          </Link>
          .
        </p>
      </div>
    );
  }

  const result = await searchDevelopersForTeam({ teamId, slugs, page });
  if (!result) {
    return (
      <div className="grid gap-4">
        {filter}
        <Alert variant="destructive" role="alert">
          <AlertDescription>Não foi possível buscar desenvolvedores agora. Tente novamente em instantes.</AlertDescription>
        </Alert>
      </div>
    );
  }

  const { items, total } = result;
  if (items.length === 0 && page > 1) redirect(searchHref(base, slugs, 1, ANCHOR));
  const pages = Math.max(1, Math.ceil(total / DEVELOPERS_PAGE_SIZE));
  const names = slugs.map((slug) => catalog.find((skill) => skill.slug === slug)?.name ?? slug);

  return (
    <div className="grid gap-4">
      {filter}

      {unknown > 0 ? (
        <p role="status" className="text-sm text-muted-foreground">
          {unknown === 1 ? "Uma habilidade do link não existe" : `${unknown} habilidades do link não existem`} e{" "}
          {unknown === 1 ? "foi ignorada" : "foram ignoradas"}.
        </p>
      ) : null}
      {truncated ? (
        <p role="status" className="text-sm text-muted-foreground">
          Usamos só as {MAX_FILTER_TAGS} primeiras habilidades escolhidas.
        </p>
      ) : null}
      {full ? (
        <p role="status" className="text-sm text-muted-foreground">
          A equipe já tem o número máximo de integrantes e convites pendentes (10). Cancele um convite ou remova um
          integrante para convidar mais pessoas.
        </p>
      ) : null}

      <p role="status" className="text-sm text-muted-foreground">
        {total === 0
          ? "Nenhum desenvolvedor encontrado."
          : `${total} ${total === 1 ? "desenvolvedor encontrado" : "desenvolvedores encontrados"} com ${joinNames(names)}.`}
      </p>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <p className="font-medium">Ninguém tem todas essas habilidades</p>
          <p className="mt-1 text-sm text-muted-foreground">Tente escolher menos habilidades.</p>
        </div>
      ) : (
        <ul className="grid gap-4">
          {items.map((candidate) => (
            <li key={candidate.id} className="relative">
              <DeveloperCard
                developer={candidate}
                footer={
                  candidate.invite_state === "available" ? (
                    full ? null : (
                      <ConfirmActionForm
                        action={inviteToTeamByProfileAction.bind(null, teamId, candidate.id)}
                        label="Convidar para a equipe"
                        pendingLabel="Enviando…"
                        variant="default"
                      />
                    )
                  ) : (
                    <p className="text-sm font-medium text-muted-foreground">{STATE_LABEL[candidate.invite_state]}</p>
                  )
                }
              />
            </li>
          ))}
        </ul>
      )}

      {pages > 1 ? (
        <nav aria-label="Paginação da busca" className="flex items-center justify-between gap-4">
          {page > 1 ? (
            <Button asChild variant="outline">
              <Link href={searchHref(base, slugs, page - 1, ANCHOR)} rel="prev">
                Anterior
              </Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">
            Página {page} de {pages}
          </span>
          {page < pages ? (
            <Button asChild variant="outline">
              <Link href={searchHref(base, slugs, page + 1, ANCHOR)} rel="next">
                Próxima
              </Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
