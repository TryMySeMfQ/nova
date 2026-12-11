import { NextResponse } from "next/server";
import { consoleLogger } from "@/features/ai/logger";
import { saveRequestSchema } from "@/features/ai/schemas";
import { saveProjectDraft, type SaveOutcome } from "@/features/ai/save-draft";
import { createDraftWriter } from "@/features/ai/server/draft-writer";
import { authorizeAssistantRequest, jsonError, readJson } from "@/features/ai/server/guard";
import { confirmLimiter, nonces } from "@/features/ai/server/state";
import { getAiConfirmationSecret } from "@/lib/env/ai";
import { EnvValidationError } from "@/lib/env/schema";


const DENIED: Record<Extract<SaveOutcome, { ok: false }>["code"], { status: number; message: string }> = {
  forbidden: { status: 403, message: "Você não tem permissão para esta ação." },
  invalid_draft: { status: 400, message: "Revise os campos do rascunho." },
  confirmation_required: { status: 409, message: "É preciso confirmar antes de salvar." },
  confirmation_invalid: { status: 409, message: "A confirmação expirou ou não corresponde a estes dados. Revise e confirme de novo." },
  already_saved: { status: 409, message: "Este rascunho já foi salvo." },
  duplicate: { status: 409, message: "Você acabou de salvar um rascunho com este título." },
  persistence_failed: { status: 500, message: "Não foi possível salvar agora. Tente de novo." },
};

/**
 * POST /api/ai/project-assistant/save  { draft, token }  ->  { projectId }
 *
 * Step 2 of saving, run by the BACKEND (tool `save_project_draft`). It writes only when the
 * token the server issued matches this user and these exact data. Creates a draft; it never
 * publishes.
 */
export async function POST(request: Request) {
  const auth = await authorizeAssistantRequest(request);
  if ("response" in auth) return auth.response;
  const { viewer } = auth;

  let secret: string;
  try {
    secret = getAiConfirmationSecret();
  } catch (error) {
    if (error instanceof EnvValidationError) return jsonError(503, "Salvar pelo assistente não está disponível no momento.");
    throw error;
  }

  const limit = await confirmLimiter.check(viewer.id);
  if (!limit.allowed) {
    return jsonError(429, "Muitas tentativas. Aguarde um pouco.", { "Retry-After": String(limit.retryAfterSeconds) });
  }

  const read = await readJson(request);
  if ("response" in read) return read.response;
  const parsed = saveRequestSchema.safeParse(read.body);
  if (!parsed.success) return jsonError(400, "Revise os campos do rascunho.");

  const outcome = await saveProjectDraft({
    viewer: { id: viewer.id, role: viewer.role },
    draft: parsed.data.draft,
    token: parsed.data.token,
    secret,
    writer: createDraftWriter(viewer.id),
    nonces,
    logger: consoleLogger,
    runId: crypto.randomUUID(),
  });

  if (!outcome.ok) {
    const { status, message } = DENIED[outcome.code];
    return jsonError(status, message);
  }
  return NextResponse.json({ projectId: outcome.projectId }, { headers: { "Cache-Control": "no-store" } });
}
