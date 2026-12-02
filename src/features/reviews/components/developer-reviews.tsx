import type { DeveloperRating, PublicReview } from "../server/queries";
import { StarRating } from "./star-rating";

const dateFormat = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });
const numberFormat = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Published reviews on a public developer profile: the average and the latest comments. */
export function DeveloperReviews({ rating, reviews }: { rating: DeveloperRating; reviews: PublicReview[] }) {
  return (
    <section aria-labelledby="avaliacoes-perfil" className="grid gap-3">
      <h2 id="avaliacoes-perfil" className="text-lg font-medium">
        Avaliações
      </h2>
      {rating.total === 0 || rating.average === null ? (
        <p className="text-muted-foreground">Ainda não há avaliações publicadas.</p>
      ) : (
        <>
          <p className="flex flex-wrap items-center gap-2">
            <StarRating rating={Math.round(rating.average)} />
            <strong>{numberFormat.format(rating.average)} de 5</strong>
            <span className="text-sm text-muted-foreground">
              · {rating.total} {rating.total === 1 ? "avaliação" : "avaliações"}
            </span>
          </p>
          <ul className="grid gap-3">
            {reviews.map((review) => (
              <li key={review.id} className="grid gap-2 rounded-xl border border-border p-5">
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <StarRating rating={review.rating} />
                  <span>{dateFormat.format(new Date(review.created_at))}</span>
                </div>
                {review.comment ? <p className="whitespace-pre-line">{review.comment}</p> : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
