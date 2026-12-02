import { z } from "zod";

/* ------------------------------------------------------------------ */
/* Input: the conversation so far                                      */
/* ------------------------------------------------------------------ */

export const MAX_MESSAGES = 20;
export const MAX_MESSAGE_CHARS = 2000;

/**
 * The browser sends the whole conversation on every turn (the server keeps no state).
 * ALL of it, assistant turns included, is treated as untrusted text: a client could have
 * forged an "assistant" message, so roles never carry authority.
 */
export const chatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1, "A mensagem não pode ficar vazia.").max(MAX_MESSAGE_CHARS, "A mensagem é longa demais."),
      }),
    )
    .min(1)
    .max(MAX_MESSAGES, "A conversa ficou longa demais. Comece uma nova.")
    // Zod runs every check even when an earlier one failed, so these must tolerate an empty list.
    .refine((messages) => messages.at(-1)?.role === "user", {
      message: "A última mensagem deve ser sua.",
    })
    .refine((messages) => (messages[0]?.content.trim().length ?? 0) >= 20, {
      message: "Descreva a sua ideia com pelo menos 20 caracteres.",
    }),
});

export type ChatMessage = z.infer<typeof chatRequestSchema>["messages"][number];

/* ------------------------------------------------------------------ */
/* Structured output of the agent                                      */
/* ------------------------------------------------------------------ */

const shortList = (max: number, itemMax: number) => z.array(z.string().trim().min(1).max(itemMax)).max(max);

export const ASSISTANT_STATUSES = ["collecting_information", "draft_ready", "needs_confirmation", "error"] as const;

export const skillSchema = z.object({
  /** Catalog id, only when the skill came from the Nova catalog (checked by the server). */
  id: z.string().nullable(),
  name: z.string().trim().min(1).max(60),
  /** `catalog`: found in the Nova catalog. `suggestion`: recommended by the model. */
  source: z.enum(["catalog", "suggestion"]),
});

export const budgetSchema = z.object({
  min_cents: z.number().int().min(100).max(1_000_000_000),
  max_cents: z.number().int().min(100).max(1_000_000_000),
  note: z.string().trim().max(300).nullable(),
});

export const assistantResultSchema = z
  .object({
    status: z.enum(ASSISTANT_STATUSES),
    /** What the assistant says to the client in this turn. */
    message: z.string().trim().min(1).max(1500),
    /** Follow-up questions, none repeating what the client already said. */
    questions: shortList(5, 300),
    title: z.string().trim().min(5).max(120).nullable(),
    description: z.string().trim().min(20).max(2000).nullable(),
    objective: z.string().trim().max(500).nullable(),
    category: z.string().trim().max(60).nullable(),
    skills: z.array(skillSchema).max(15),
    functional_requirements: shortList(20, 250),
    non_functional_requirements: shortList(10, 250),
    deliverables: shortList(15, 250),
    suggested_deadline: z.string().trim().max(120).nullable(),
    suggested_budget: budgetSchema.nullable(),
    hiring_modality: z.enum(["individual", "team"]).nullable(),
    conditions: shortList(10, 300),
    missing_information: shortList(15, 250),
    recommendations: shortList(10, 300),
    assumptions: shortList(10, 300),
  })
  .strict()
  .refine((value) => value.suggested_budget === null || value.suggested_budget.max_cents >= value.suggested_budget.min_cents, {
    path: ["suggested_budget"],
    message: "max must be greater than or equal to min",
  })
  .refine((value) => value.status === "collecting_information" || value.status === "error" || (value.title !== null && value.description !== null), {
    path: ["title"],
    message: "a draft needs a title and a description",
  });

export type AssistantResult = z.infer<typeof assistantResultSchema>;

/* ------------------------------------------------------------------ */
/* What the client confirms and the backend saves                      */
/* ------------------------------------------------------------------ */

const lines = (max: number, itemMax: number) => z.array(z.string().trim().min(1).max(itemMax)).max(max);

export const MAX_DESCRIPTION_CHARS = 5000;

/**
 * The draft the CLIENT reviewed and edited. The saved project is built only from this, never
 * from raw model output. Limits mirror `projectSchema` (features/projects).
 */
export const saveDraftSchema = z
  .object({
    title: z.string().trim().min(5).max(120),
    description: z.string().trim().min(20).max(2000),
    objective: z.string().trim().max(500).nullable(),
    category: z.string().trim().max(60).nullable(),
    skills: lines(15, 60),
    functional_requirements: lines(20, 250),
    non_functional_requirements: lines(10, 250),
    deliverables: lines(15, 250),
    suggested_deadline: z.string().trim().max(120).nullable(),
    budget_min_cents: z.number().int().min(100).max(1_000_000_000),
    budget_max_cents: z.number().int().min(100).max(1_000_000_000),
    slots: z.number().int().min(1).max(10),
    hiring_modality: z.enum(["individual", "team"]),
    conditions: lines(10, 300),
  })
  .strict()
  .refine((draft) => draft.budget_max_cents >= draft.budget_min_cents, {
    path: ["budget_max_cents"],
    message: "O valor máximo deve ser maior ou igual ao mínimo.",
  })
  .refine((draft) => composeDescription(draft).length <= MAX_DESCRIPTION_CHARS, {
    path: ["description"],
    message: "O rascunho ficou longo demais para um projeto.",
  });

export type SaveDraft = z.infer<typeof saveDraftSchema>;

function section(title: string, items: string[]): string[] {
  return items.length === 0 ? [] : ["", `${title}:`, ...items.map((item) => `- ${item}`)];
}

/** Builds the project description (the only free-text column) from the structured draft. */
type DescriptionParts = {
  description: string;
  objective: string | null;
  category: string | null;
  skills: string[];
  functional_requirements: string[];
  non_functional_requirements: string[];
  deliverables: string[];
  suggested_deadline: string | null;
  conditions: string[];
};

export function composeDescription(draft: DescriptionParts): string {
  const parts: string[] = [draft.description];
  if (draft.objective) parts.push("", `Objetivo: ${draft.objective}`);
  if (draft.category) parts.push(`Categoria: ${draft.category}`);
  parts.push(...section("Habilidades desejadas", draft.skills));
  parts.push(...section("Requisitos funcionais", draft.functional_requirements));
  parts.push(...section("Requisitos não funcionais", draft.non_functional_requirements));
  parts.push(...section("Entregáveis", draft.deliverables));
  if (draft.suggested_deadline) parts.push("", `Prazo desejado: ${draft.suggested_deadline}`);
  parts.push(...section("Condições e observações", draft.conditions));
  return parts.join("\n").trim();
}

export const confirmationRequestSchema = z.object({ draft: saveDraftSchema });
export const saveRequestSchema = z.object({ draft: saveDraftSchema, token: z.string().min(20).max(2000) });

/* ------------------------------------------------------------------ */
/* Tool inputs                                                         */
/* ------------------------------------------------------------------ */

export const skillCatalogInputSchema = z.object({
  query: z.string().trim().min(2).max(60).optional(),
  category: z.string().trim().min(2).max(60).optional(),
});
