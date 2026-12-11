import { NextResponse } from "next/server";
import { issueConfirmation } from "@/features/ai/confirmation";
import { consoleLogger } from "@/features/ai/logger";
import { composeDescription, confirmationRequestSchema } from "@/features/ai/schemas";
import { authorizeAssistantRequest, jsonError, readJson, userRef } from "@/features/ai/server/guard";
import { confirmLimiter } from "@/features/ai/server/state";
import { getAiConfirmationSecret } from "@/lib/env/ai";
import { EnvValidationError } from "@/lib/env/schema";


/**
 * POST /api/ai/project-assistant/confirmation  { draft }  ->  { token, expiresAt, summary }
 *
 * Step 1 of saving: the server validates the exact draft the client reviewed and returns what
 * WILL be done, plus a token bound to this user and these data. Nothing is written here. The
 * model takes no part in this endpoint.
 */
export async function POST(request: Request) {
  const auth = await authorizeAssistantRequest(request);
  if ("response" in auth) return auth.response;
  const { viewer } = auth;

  let secret: string;
  try {
    secret = getAiConfirmationSecret();
  } catch (error) {
    if (error instanceof EnvValidationError) {
      consoleLogger.event("ai.config.error", { reason: "confirmation_not_configured" });
      return jsonError(503, "Salvar pelo assistente não está disponível no momento.");
    }
    throw error;
  }

  const limit = await confirmLimiter.check(viewer.id);
  if (!limit.allowed) {
    return jsonError(429, "Muitas tentativas. Aguarde um pouco.", { "Retry-After": String(limit.retryAfterSeconds) });
  }

  const read = await readJson(request);
  if ("response" in read) return read.response;
  const parsed = confirmationRequestSchema.safeParse(read.body);
  if (!parsed.success) return jsonError(400, parsed.error.issues[0]?.message ?? "Revise os campos do rascunho.");

  const draft = parsed.data.draft;
  const { token, expiresAt } = issueConfirmation({ secret, userId: viewer.id, draft });
  consoleLogger.event("ai.confirmation.issued", { userRef: await userRef(viewer.id) });

  return NextResponse.json(
    {
      token,
      expiresAt,
      summary: {
        action: "Criar um rascunho de projeto na sua conta. O projeto NÃO será publicado.",
        title: draft.title,
        modality: draft.hiring_modality,
        slots: draft.slots,
        budget_min_cents: draft.budget_min_cents,
        budget_max_cents: draft.budget_max_cents,
        description: composeDescription(draft),
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
