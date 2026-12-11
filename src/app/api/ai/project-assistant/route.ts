import { NextResponse } from "next/server";
import { AgentError, runProjectAssistant, type AgentErrorCode } from "@/features/ai/agent";
import { consoleLogger } from "@/features/ai/logger";
import { createLlmClientFromEnv, modelFor } from "@/features/ai/providers";
import { chatRequestSchema } from "@/features/ai/schemas";
import { authorizeAssistantRequest, jsonError, readJson, userRef } from "@/features/ai/server/guard";
import { createSkillCatalogReader } from "@/features/ai/server/skills-reader";
import { chatLimiter } from "@/features/ai/server/state";
import { getAiEnv } from "@/lib/env/ai";
import { EnvValidationError } from "@/lib/env/schema";

// A turn can take a while (model + tools).
export const maxDuration = 60;

const FAILURE: Record<AgentErrorCode, { status: number; message: string }> = {
  iteration_limit: { status: 502, message: "O assistente não conseguiu concluir esta etapa. Tente descrever com mais detalhes." },
  tool_call_limit: { status: 502, message: "O assistente não conseguiu concluir esta etapa. Tente de novo." },
  token_limit: { status: 502, message: "A conversa ficou grande demais para o assistente. Comece uma nova." },
  timeout: { status: 504, message: "O assistente demorou demais para responder. Tente de novo." },
  refusal: { status: 422, message: "O assistente não pôde ajudar com esse pedido. Reescreva e tente de novo." },
  truncated: { status: 502, message: "A resposta do assistente veio incompleta. Tente de novo." },
  invalid_output: { status: 502, message: "O assistente devolveu uma resposta inválida. Tente de novo." },
  unsafe_output: { status: 502, message: "A resposta foi descartada por segurança. Tente com outra descrição." },
  llm_unavailable: { status: 503, message: "O assistente está indisponível agora. Tente em alguns minutos." },
  llm_misconfigured: { status: 503, message: "O assistente não está disponível no momento." },
  llm_error: { status: 502, message: "O assistente falhou. Tente de novo." },
};

/**
 * POST /api/ai/project-assistant  { messages }  ->  { result }
 * One turn of the conversation. Read-only: it never writes anything. The provider key stays on
 * the server; the browser never sees it.
 */
export async function POST(request: Request) {
  const auth = await authorizeAssistantRequest(request);
  if ("response" in auth) return auth.response;
  const { viewer } = auth;

  let env;
  try {
    env = getAiEnv();
  } catch (error) {
    if (error instanceof EnvValidationError) {
      consoleLogger.event("ai.config.error", { reason: "not_configured" });
      return jsonError(503, "O assistente não está disponível no momento.");
    }
    throw error;
  }

  const limit = await chatLimiter.check(viewer.id);
  if (!limit.allowed) {
    return jsonError(429, "Você já fez várias perguntas seguidas. Aguarde um pouco e tente de novo.", {
      "Retry-After": String(limit.retryAfterSeconds),
    });
  }

  const read = await readJson(request);
  if ("response" in read) return read.response;
  const parsed = chatRequestSchema.safeParse(read.body);
  if (!parsed.success) return jsonError(400, parsed.error.issues[0]?.message ?? "Pedido inválido.");

  try {
    const result = await runProjectAssistant(parsed.data.messages, {
      client: createLlmClientFromEnv(env, consoleLogger),
      catalog: createSkillCatalogReader(),
      logger: consoleLogger,
      model: modelFor(env, env.AI_PROVIDERS[0]),
      userRef: await userRef(viewer.id),
    });
    return NextResponse.json({ result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AgentError) {
      const { status, message } = FAILURE[error.code];
      return jsonError(status, message);
    }
    consoleLogger.event("ai.run.error", { code: "unexpected" });
    return jsonError(500, "Algo deu errado. Tente de novo.");
  }
}
