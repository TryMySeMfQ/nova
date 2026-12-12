import { createLlmClient, type LlmClient } from "../agent";
import type { AiLogger } from "../logger";
import type { AiEnv } from "@/lib/env/ai";
import { createFallbackClient, type ProviderEntry } from "./fallback";
import { createGeminiClient } from "./gemini";
import { createGroqClient } from "./openai-compatible";

type ProviderName = AiEnv["AI_PROVIDERS"][number];

export function modelFor(env: AiEnv, provider: ProviderName): string {
  if (provider === "gemini") return env.GEMINI_MODEL!;
  if (provider === "groq") return env.GROQ_MODEL!;
  return env.AI_MODEL;
}

function entryFor(env: AiEnv, name: ProviderName): ProviderEntry {
  const model = modelFor(env, name);
  if (name === "gemini") return { name, client: createGeminiClient({ apiKey: env.GEMINI_API_KEY!, thinkingLevel: env.GEMINI_THINKING_LEVEL }), model };
  if (name === "groq") return { name, client: createGroqClient({ apiKey: env.GROQ_API_KEY! }), model };
  return { name, client: createLlmClient(env.ANTHROPIC_API_KEY!), model };
}

/** The client for the providers listed in AI_PROVIDERS, in order of preference. */
export function createLlmClientFromEnv(env: AiEnv, logger?: AiLogger): LlmClient {
  return createFallbackClient(env.AI_PROVIDERS.map((name) => entryFor(env, name)), logger);
}
