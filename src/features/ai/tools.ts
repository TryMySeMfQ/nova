import type Anthropic from "@anthropic-ai/sdk";
import { cleanDeep } from "./sanitize";
import { skillCatalogInputSchema } from "./schemas";

/** A skill of the Nova catalog (table `skills`). */
export type CatalogSkill = { id: string; name: string; category: string; related: string[] };

/** Read-only access to the catalog. The real one runs with the user's own session (RLS). */
export type SkillCatalogReader = {
  search(filter: { query?: string; category?: string }, limit: number): Promise<CatalogSkill[]>;
};

export type ToolOutcome =
  | { ok: true; data: unknown }
  | { ok: false; code: "tool_not_allowed" | "invalid_input" | "tool_timeout" | "tool_failed"; message: string };

/**
 * The ONLY tool the model may call. It is read-only. `save_project_draft` is a tool of the
 * system too, but the model cannot reach it: it runs only from the confirmation endpoint,
 * after the client confirmed (see save-draft.ts). Naming it here would only invite a
 * model that was talked into calling it.
 */
export const MODEL_TOOLS: Anthropic.Tool[] = [
  {
    name: "get_skill_catalog",
    description:
      "Look up skills and technologies in the Nova catalog (id, name, category, related technologies). Use it before recommending skills so you only cite real catalog entries. Called with no filters it lists the catalog (up to 50 entries), so one call is usually enough. Read-only. Returns an empty list when nothing matches.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional search term, 2 to 60 characters (e.g. 'react')." },
        category: { type: "string", description: "Optional category name, 2 to 60 characters (e.g. 'Mobile')." },
      },
      additionalProperties: false,
    },
  },
];

export const ALLOWED_TOOL_NAMES: ReadonlySet<string> = new Set(MODEL_TOOLS.map((tool) => tool.name));

// One call without filters must be able to return the whole catalog (45 skills today). With a smaller
// limit the model searched skill by skill and ran out of the 5 iterations the spec allows.
export const CATALOG_LIMIT = 50;

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("tool_timeout")), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Runs a tool the model asked for. It checks the allow-list first, validates the input with
 * Zod, and turns every failure into a structured outcome. It never throws and never returns
 * a raw error message (which could carry internals) to the model.
 */
export async function executeModelTool(
  name: string,
  rawInput: unknown,
  catalog: SkillCatalogReader,
  { timeoutMs = 8000 }: { timeoutMs?: number } = {},
): Promise<ToolOutcome> {
  if (!ALLOWED_TOOL_NAMES.has(name)) {
    return { ok: false, code: "tool_not_allowed", message: "This tool does not exist or is not available to you." };
  }
  try {
    const parsed = skillCatalogInputSchema.safeParse(rawInput);
    if (!parsed.success) return { ok: false, code: "invalid_input", message: "Invalid input for get_skill_catalog." };
    const skills = await withTimeout(catalog.search(parsed.data, CATALOG_LIMIT), timeoutMs);
    return { ok: true, data: cleanDeep({ count: skills.length, skills: skills.slice(0, CATALOG_LIMIT) }) };
  } catch (error) {
    if (error instanceof Error && error.message === "tool_timeout") {
      return { ok: false, code: "tool_timeout", message: "The catalog took too long. Continue without it and say so." };
    }
    return { ok: false, code: "tool_failed", message: "The catalog is unavailable. Continue without it and say so." };
  }
}
