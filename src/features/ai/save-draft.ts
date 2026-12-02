import { verifyConfirmation, type NonceStore } from "./confirmation";
import type { AiLogger } from "./logger";
import { composeDescription, saveDraftSchema, type SaveDraft } from "./schemas";

/** Writes a project DRAFT with the signed-in user's own session (so RLS applies). */
export type DraftWriter = {
  /** True when this user already created a draft with the same title in the last minutes. */
  hasRecentDuplicate(title: string, sinceMs: number): Promise<boolean>;
  createDraft(input: {
    title: string;
    description: string;
    minCents: number;
    maxCents: number;
    slots: number;
    modality: "individual" | "team";
  }): Promise<{ id: string }>;
};

export type SaveOutcome =
  | { ok: true; projectId: string }
  | {
      ok: false;
      code:
        | "forbidden"
        | "invalid_draft"
        | "confirmation_required"
        | "confirmation_invalid"
        | "already_saved"
        | "duplicate"
        | "persistence_failed";
    };

const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

/**
 * Tool `save_project_draft`. It is executed by the BACKEND only, from the confirmation
 * endpoint, and only with a token the server issued for this exact draft. The model cannot
 * call it. It creates a DRAFT: it can neither publish nor edit an existing project.
 *
 * Order matters: authorisation, schema, confirmation, single use, duplicate, then write.
 */
export async function saveProjectDraft({
  viewer,
  draft: rawDraft,
  token,
  secret,
  writer,
  nonces,
  logger,
  runId = "save",
  now = Date.now(),
}: {
  viewer: { id: string; role: string };
  draft: unknown;
  token: string | null | undefined;
  secret: string;
  writer: DraftWriter;
  nonces: NonceStore;
  logger: AiLogger;
  runId?: string;
  now?: number;
}): Promise<SaveOutcome> {
  const deny = (code: Extract<SaveOutcome, { ok: false }>["code"], extra: Record<string, unknown> = {}) => {
    logger.event("ai.save.denied", { runId, code, ...extra });
    return { ok: false, code } as const;
  };

  if (viewer.role !== "client") return deny("forbidden");

  const parsed = saveDraftSchema.safeParse(rawDraft);
  if (!parsed.success) return deny("invalid_draft");
  const draft: SaveDraft = parsed.data;

  if (!token) return deny("confirmation_required");
  const check = verifyConfirmation({ secret, token, userId: viewer.id, draft, now });
  if (!check.ok) return deny("confirmation_invalid", { reason: check.reason });

  if (!nonces.consume(check.nonce, check.expiresAt, now)) return deny("already_saved");

  try {
    if (await writer.hasRecentDuplicate(draft.title, DUPLICATE_WINDOW_MS)) {
      nonces.release(check.nonce);
      return deny("duplicate");
    }
    const { id } = await writer.createDraft({
      title: draft.title,
      description: composeDescription(draft),
      minCents: draft.budget_min_cents,
      maxCents: draft.budget_max_cents,
      slots: draft.slots,
      modality: draft.hiring_modality,
    });
    logger.event("ai.save", { runId, ok: true });
    return { ok: true, projectId: id };
  } catch {
    // The write failed: free the token so the client can try again.
    nonces.release(check.nonce);
    logger.event("ai.save.error", { runId, code: "persistence_failed" });
    return { ok: false, code: "persistence_failed" };
  }
}
