import { StarRating } from "@/features/reviews/components/star-rating";
import type { TeamRating } from "../server/queries";

const numberFormat = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * The collective reputation of a team (issue #13, D-110). Separate from each member's own reputation: it is
 * the average of what contractors gave the developers hired on the team's completed projects. A team with no
 * ratings says so instead of showing a zero. It is only shown, never used to filter or rank teams.
 */
export function TeamReputation({ rating }: { rating: TeamRating }) {
  return (
    <section aria-labelledby="reputacao-equipe" className="grid gap-2">
      <h3 id="reputacao-equipe" className="text-lg font-medium">
        Reputação da equipe
      </h3>
      {rating.total === 0 || rating.average === null ? (
        <p className="text-muted-foreground">Sem avaliações ainda.</p>
      ) : (
        <p className="flex flex-wrap items-center gap-2">
          <StarRating rating={Math.round(rating.average)} />
          <strong>{numberFormat.format(rating.average)} de 5</strong>
          <span className="text-sm text-muted-foreground">
            · {rating.total} {rating.total === 1 ? "avaliação" : "avaliações"}
          </span>
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Média das notas que contratantes deram aos integrantes em projetos concluídos da equipe. É separada da reputação de
        cada pessoa.
      </p>
    </section>
  );
}
