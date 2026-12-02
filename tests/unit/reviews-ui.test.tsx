import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ActionState } from "@/features/identity/types";
import { ContractReviews } from "@/features/reviews/components/contract-reviews";
import { DeveloperReviews } from "@/features/reviews/components/developer-reviews";
import { StarRating } from "@/features/reviews/components/star-rating";
import { isReviewWindowOpen, reviewSchema, reviewWindowEnd } from "@/features/reviews/schemas";
import type { ReviewRow } from "@/features/reviews/server/queries";

const action = vi.fn<(prev: ActionState, data: FormData) => Promise<ActionState>>();

const VIEWER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const COMPLETED = "2026-12-01T12:00:00.000Z";

function row(overrides: Partial<ReviewRow>): ReviewRow {
  return {
    id: "r1",
    contract_id: "c1",
    reviewer_id: VIEWER,
    reviewee_id: OTHER,
    rating: 4,
    comment: null,
    created_at: COMPLETED,
    reviewer: { display_name: "Ana" },
    ...overrides,
  };
}

function renderSection(overrides: Partial<Parameters<typeof ContractReviews>[0]> = {}) {
  return render(
    <ContractReviews
      viewerId={VIEWER}
      reviewees={[{ id: OTHER, name: "Bruno" }]}
      reviews={[]}
      completedAt={COMPLETED}
      windowOpen
      submitAction={() => action}
      reportAction={() => action}
      {...overrides}
    />,
  );
}

describe("review window and schema", () => {
  it("closes 14 days after completion", () => {
    expect(reviewWindowEnd(COMPLETED).toISOString()).toBe("2026-12-15T12:00:00.000Z");
    expect(isReviewWindowOpen(COMPLETED, new Date("2026-12-15T11:59:59.000Z"))).toBe(true);
    expect(isReviewWindowOpen(COMPLETED, new Date("2026-12-15T12:00:00.000Z"))).toBe(false);
  });

  it("accepts 1 to 5 and turns a blank comment into null", () => {
    expect(reviewSchema.parse({ rating: "5", comment: "   " })).toEqual({ rating: 5, comment: null });
    for (const rating of ["0", "6", "2.5", "", "x"]) {
      expect(reviewSchema.safeParse({ rating, comment: "" }).success).toBe(false);
    }
    expect(reviewSchema.safeParse({ rating: "3", comment: "a".repeat(1001) }).success).toBe(false);
  });
});

describe("StarRating", () => {
  it("exposes the value to assistive technology", () => {
    render(<StarRating rating={4} />);
    expect(screen.getByRole("img", { name: "4 de 5 estrelas" })).toBeInTheDocument();
  });
});

describe("ContractReviews", () => {
  it("shows a form for each person still to review while the window is open", () => {
    renderSection();
    expect(screen.getByText("Sua nota para Bruno")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar avaliação" })).toBeInTheDocument();
    expect(screen.getByText(/só aparece para a outra pessoa quando ela também avaliar/)).toBeInTheDocument();
  });

  it("shows your own review instead of the form once sent", () => {
    renderSection({ reviews: [row({ rating: 5, comment: "Entrega no prazo." })] });
    expect(screen.queryByRole("button", { name: "Enviar avaliação" })).not.toBeInTheDocument();
    expect(screen.getByText("Sua avaliação de Bruno")).toBeInTheDocument();
    expect(screen.getByText("Entrega no prazo.")).toBeInTheDocument();
  });

  it("explains the missed deadline and hides the form after the window", () => {
    renderSection({ windowOpen: false });
    expect(screen.queryByRole("button", { name: "Enviar avaliação" })).not.toBeInTheDocument();
    expect(screen.getByText("Você não avaliou Bruno dentro do prazo.")).toBeInTheDocument();
    expect(screen.getByText("Você não recebeu avaliações nesta contratação.")).toBeInTheDocument();
  });

  it("lists received reviews with a report control, and an empty state otherwise", () => {
    const { unmount } = renderSection();
    expect(screen.getByText(/Nada por aqui ainda/)).toBeInTheDocument();
    unmount();

    renderSection({
      reviews: [row({ id: "r2", reviewer_id: OTHER, reviewee_id: VIEWER, rating: 3, comment: "Bom contato." })],
    });
    const item = screen.getByText("Bom contato.").closest("li") as HTMLElement;
    expect(within(item).getByRole("img", { name: "3 de 5 estrelas" })).toBeInTheDocument();
    expect(within(item).getByText("Denunciar esta avaliação")).toBeInTheDocument();
  });
});

describe("DeveloperReviews", () => {
  it("shows an empty state without reviews", () => {
    render(<DeveloperReviews rating={{ average: null, total: 0 }} reviews={[]} />);
    expect(screen.getByText("Ainda não há avaliações publicadas.")).toBeInTheDocument();
  });

  it("shows the average, the count and the comments", () => {
    render(
      <DeveloperReviews
        rating={{ average: 4.5, total: 2 }}
        reviews={[
          { id: "a", rating: 5, comment: "Excelente.", created_at: COMPLETED },
          { id: "b", rating: 4, comment: null, created_at: COMPLETED },
        ]}
      />,
    );
    expect(screen.getByText("4,5 de 5")).toBeInTheDocument();
    expect(screen.getByText(/2 avaliações/)).toBeInTheDocument();
    expect(screen.getByText("Excelente.")).toBeInTheDocument();
  });
});
