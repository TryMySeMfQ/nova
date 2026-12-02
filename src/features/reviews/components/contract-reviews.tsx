import { ReportButton } from "@/features/reports/components/report-forms";
import type { ActionState } from "@/features/identity/types";
import type { ReviewRow } from "../server/queries";
import { reviewWindowEnd } from "../schemas";
import { ReviewForm } from "./review-form";
import { StarRating } from "./star-rating";

type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

export type Reviewee = { id: string; name: string };

type ContractReviewsProps = {
  viewerId: string;
  /** People the viewer may review in this contract (the contractor reviews the hired developers; they review the contractor). */
  reviewees: Reviewee[];
  /** Reviews the viewer can see, already filtered by the database (RLS). */
  reviews: ReviewRow[];
  completedAt: string;
  windowOpen: boolean;
  submitAction: (revieweeId: string) => FormAction;
  reportAction: (reviewId: string) => FormAction;
};

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long", year: "numeric" });

/** The reviews section of a completed contract: write yours, see yours and the ones you received. */
export function ContractReviews({
  viewerId,
  reviewees,
  reviews,
  completedAt,
  windowOpen,
  submitAction,
  reportAction,
}: ContractReviewsProps) {
  const received = reviews.filter((review) => review.reviewee_id === viewerId);
  const windowEnd = dateFormat.format(reviewWindowEnd(completedAt));

  return (
    <section className="grid gap-6" aria-labelledby="avaliacoes">
      <div className="grid gap-2">
        <h2 id="avaliacoes" className="text-xl font-semibold">
          Avaliações
        </h2>
        <p className="text-sm text-muted-foreground">
          {windowOpen
            ? `Vocês têm até ${windowEnd} para se avaliarem. Para evitar retaliação, cada avaliação só aparece para a outra pessoa quando ela também avaliar ou quando o prazo terminar.`
            : `O prazo para avaliar terminou em ${windowEnd}.`}
        </p>
      </div>

      <div className="grid gap-4">
        {reviewees.map((reviewee) => {
          const mine = reviews.find((r) => r.reviewer_id === viewerId && r.reviewee_id === reviewee.id);
          return (
            <div key={reviewee.id} className="grid gap-3">
              {mine ? (
                <div className="grid gap-2 rounded-xl border border-border p-5">
                  <p className="text-sm text-muted-foreground">Sua avaliação de {reviewee.name}</p>
                  <StarRating rating={mine.rating} />
                  {mine.comment ? <p className="whitespace-pre-line">{mine.comment}</p> : null}
                </div>
              ) : windowOpen ? (
                <ReviewForm action={submitAction(reviewee.id)} id={`review-${reviewee.id}`} who={reviewee.name} />
              ) : (
                <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">
                  Você não avaliou {reviewee.name} dentro do prazo.
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="grid gap-3" aria-labelledby="avaliacoes-recebidas">
        <h3 id="avaliacoes-recebidas" className="text-lg font-medium">
          Avaliações que você recebeu
        </h3>
        {received.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">
            {windowOpen
              ? "Nada por aqui ainda. A avaliação da outra pessoa aparece quando você também avaliar ou quando o prazo terminar."
              : "Você não recebeu avaliações nesta contratação."}
          </p>
        ) : (
          <ul className="grid gap-3">
            {received.map((review) => (
              <li key={review.id} className="grid gap-2 rounded-xl border border-border p-5">
                <p className="text-sm text-muted-foreground">
                  {review.reviewer?.display_name ?? "Alguém"} · {dateFormat.format(new Date(review.created_at))}
                </p>
                <StarRating rating={review.rating} />
                {review.comment ? <p className="whitespace-pre-line">{review.comment}</p> : null}
                <ReportButton
                  action={reportAction(review.id)}
                  label="Denunciar esta avaliação"
                  id={`report-review-${review.id}`}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
