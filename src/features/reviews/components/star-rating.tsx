import { ratingLabel } from "../schemas";

/** Read-only stars. The accessible name carries the value; the glyphs are decoration. */
export function StarRating({ rating }: { rating: number }) {
  return (
    <span role="img" aria-label={ratingLabel(rating)} className="whitespace-nowrap">
      <span aria-hidden="true" className="text-success">
        {"★".repeat(rating)}
      </span>
      <span aria-hidden="true" className="text-muted-foreground">
        {"★".repeat(5 - rating)}
      </span>
    </span>
  );
}
