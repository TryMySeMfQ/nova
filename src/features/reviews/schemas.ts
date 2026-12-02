import { z } from "zod";

/** After a contract is completed, both sides have this many days to review each other (Q10). */
export const REVIEW_WINDOW_DAYS = 14;

export const reviewSchema = z.object({
  rating: z.coerce
    .number({ error: "Escolha uma nota de 1 a 5." })
    .int("Escolha uma nota de 1 a 5.")
    .min(1, "Escolha uma nota de 1 a 5.")
    .max(5, "Escolha uma nota de 1 a 5."),
  comment: z
    .string()
    .trim()
    .max(1000, "O comentário deve ter no máximo 1000 caracteres.")
    .transform((value) => (value === "" ? null : value)),
});

export function reviewWindowEnd(completedAt: string): Date {
  return new Date(new Date(completedAt).getTime() + REVIEW_WINDOW_DAYS * 24 * 60 * 60 * 1000);
}

export function isReviewWindowOpen(completedAt: string, now: Date = new Date()): boolean {
  return reviewWindowEnd(completedAt).getTime() > now.getTime();
}

export function ratingLabel(rating: number): string {
  return `${rating} de 5 estrelas`;
}
