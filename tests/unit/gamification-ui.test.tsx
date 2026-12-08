import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BadgeCatalog } from "@/features/gamification/components/badge-catalog";
import { ChallengesList } from "@/features/gamification/components/challenges-list";
import { MissionsList } from "@/features/gamification/components/missions-list";
import { ProgressSummary } from "@/features/gamification/components/progress-summary";
import { PublicBadges } from "@/features/gamification/components/public-badges";
import { MISSIONS, levelName } from "@/features/gamification/constants";
import { challengeSchema, reasonSchema } from "@/features/gamification/schemas";
import type { BadgeDef, ChallengeView, Progress } from "@/features/gamification/server/queries";

// The component only binds the action; it never runs here.
vi.mock("@/features/gamification/actions", () => ({
  setBadgeVisibilityAction: vi.fn(async () => ({ status: "idle" })),
}));

const progress = (overrides: Partial<Progress> = {}): Progress => ({
  xp: 160,
  level: 2,
  level_floor: 100,
  next_level_at: 250,
  frozen: false,
  ...overrides,
});

const catalog: BadgeDef[] = [
  { code: "profile_complete", name: "Perfil completo", description: "Seu perfil está pronto.", criterion: "Bio com 20 caracteres.", icon: "user-check" },
  { code: "five_deliveries", name: "Cinco entregas", description: "Experiência comprovada.", criterion: "Concluir 5 contratações.", icon: "trophy" },
];

describe("levels", () => {
  it("names each level and never goes out of range", () => {
    expect(levelName(1)).toBe("Iniciante");
    expect(levelName(6)).toBe("Referência");
    expect(levelName(0)).toBe("Iniciante");
    expect(levelName(99)).toBe("Referência");
  });
});

describe("ProgressSummary", () => {
  it("shows level, XP and the distance to the next level as text and as a progress bar", () => {
    render(<ProgressSummary progress={progress()} />);
    expect(screen.getByRole("heading", { name: "Nível 2 · Explorador" })).toBeInTheDocument();
    expect(screen.getByText(/160 XP/)).toBeInTheDocument();
    expect(screen.getByText("Faltam 90 XP para o nível 3 (Construtor).")).toBeInTheDocument();
    const bar = screen.getByRole("progressbar", { name: "Progresso até o nível Construtor" });
    expect(bar).toHaveAttribute("aria-valuenow", "40"); // 60 of 150
  });

  it("says so at the top level", () => {
    render(<ProgressSummary progress={progress({ xp: 2500, level: 6, level_floor: 2000, next_level_at: null })} />);
    expect(screen.getByText(/nível mais alto/)).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("warns when the account is frozen", () => {
    render(<ProgressSummary progress={progress({ frozen: true })} />);
    expect(screen.getByRole("status")).toHaveTextContent(/congelada/);
  });
});

describe("MissionsList", () => {
  it("marks done missions as text for screen readers and links the pending ones", () => {
    render(<MissionsList earnedBadges={new Set(["profile_complete"])} />);
    expect(screen.getByRole("heading", { name: `Missões (1 de ${MISSIONS.length})` })).toBeInTheDocument();
    const items = screen.getAllByRole("listitem");
    expect(within(items[0]).getByText("(concluída)")).toBeInTheDocument();
    expect(within(items[0]).queryByRole("link")).not.toBeInTheDocument();
    expect(within(items[1]).getByText("(pendente)")).toBeInTheDocument();
    expect(within(items[1]).getByRole("link", { name: "Ir agora" })).toHaveAttribute("href", "/projetos");
  });
});

describe("BadgeCatalog", () => {
  it("shows earned and locked badges with their state in words", () => {
    render(<BadgeCatalog catalog={catalog} mine={[{ badge_code: "profile_complete", is_public: false }]} />);
    expect(screen.getByRole("heading", { name: "Medalhas (1 de 2)" })).toBeInTheDocument();
    const [earned, locked] = screen.getAllByRole("listitem");
    expect(within(earned).getByText("Conquistada")).toBeInTheDocument();
    expect(within(earned).getByText("Não aparece no seu perfil público.")).toBeInTheDocument();
    expect(within(earned).getByRole("button", { name: "Mostrar no perfil" })).toBeInTheDocument();
    expect(within(locked).getByText("Bloqueada")).toBeInTheDocument();
    expect(within(locked).getByText("Como conquistar: Concluir 5 contratações.")).toBeInTheDocument();
    expect(within(locked).queryByRole("button")).not.toBeInTheDocument();
  });

  it("offers to hide a badge that is public", () => {
    render(<BadgeCatalog catalog={catalog} mine={[{ badge_code: "profile_complete", is_public: true }]} />);
    expect(screen.getByText("Aparece no seu perfil público.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ocultar do perfil" })).toBeInTheDocument();
  });
});

describe("ChallengesList", () => {
  const challenge = (overrides: Partial<ChallengeView> = {}): ChallengeView => ({
    id: "c1",
    title: "Conclua uma entrega",
    description: "Conclua uma contratação durante o desafio.",
    condition_kind: "contracts_completed",
    target: 2,
    starts_at: "2026-12-01T03:00:00.000Z",
    ends_at: "2026-12-31T03:00:00.000Z",
    reward_xp: 80,
    progress: 1,
    done: false,
    ended: false,
    ...overrides,
  });

  it("has an empty state", () => {
    render(<ChallengesList challenges={[]} />);
    expect(screen.getByText(/Não há desafios no momento/)).toBeInTheDocument();
  });

  it("shows progress, bonus and status in words", () => {
    render(<ChallengesList challenges={[challenge()]} />);
    expect(screen.getByText("Em andamento")).toBeInTheDocument();
    expect(screen.getByText(/Contratações concluídas: 1 de 2/)).toBeInTheDocument();
    expect(screen.getByText(/Bônus de 80 XP/)).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Progresso em Conclua uma entrega" })).toHaveAttribute("aria-valuenow", "50");
  });

  it("distinguishes completed and ended challenges", () => {
    render(<ChallengesList challenges={[challenge({ done: true, progress: 2 }), challenge({ id: "c2", ended: true })]} />);
    expect(screen.getByText("Concluído")).toBeInTheDocument();
    expect(screen.getByText("Encerrado")).toBeInTheDocument();
  });
});

describe("PublicBadges", () => {
  it("renders nothing when the developer shows no badge", () => {
    const { container } = render(<PublicBadges badges={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows only the chosen badges, without XP or level", () => {
    render(<PublicBadges badges={[catalog[0]]} />);
    expect(screen.getByRole("heading", { name: "Medalhas" })).toBeInTheDocument();
    expect(screen.getByText("Perfil completo")).toBeInTheDocument();
    expect(screen.queryByText(/XP|Nível/)).not.toBeInTheDocument();
  });
});

describe("challenge schema", () => {
  const valid = {
    title: "Conclua uma entrega",
    description: "Conclua uma contratação durante o desafio.",
    condition: "contracts_completed",
    target: "2",
    rewardXp: "80",
    startsAt: "2026-12-10T09:00",
    endsAt: "2026-12-31T23:59",
  };

  it("accepts a valid challenge and reads the dates as Brazil time", () => {
    const parsed = challengeSchema.parse(valid);
    expect(parsed.target).toBe(2);
    expect(parsed.rewardXp).toBe(80);
    expect(parsed.startsAt.toISOString()).toBe("2026-12-10T12:00:00.000Z");
  });

  it.each([
    ["a free-form condition", { condition: "anything" }, "condition"],
    ["a bonus above 100 XP", { rewardXp: "101" }, "rewardXp"],
    ["a zero target", { target: "0" }, "target"],
    ["a short title", { title: "ab" }, "title"],
    ["an end before the start", { endsAt: "2026-12-01T00:00" }, "endsAt"],
    ["a period above 180 days", { endsAt: "2027-12-31T00:00" }, "endsAt"],
    ["a missing date", { startsAt: "" }, "startsAt"],
  ])("rejects %s", (_name, override, field) => {
    const result = challengeSchema.safeParse({ ...valid, ...override });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path[0])).toContain(field);
  });

  it("requires a written reason of at least 10 characters for administrative actions", () => {
    expect(reasonSchema.safeParse({ reason: "curto" }).success).toBe(false);
    expect(reasonSchema.safeParse({ reason: "Fraude comprovada." }).success).toBe(true);
  });
});
