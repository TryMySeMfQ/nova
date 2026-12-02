import "server-only";
import { z } from "zod";
import { parseEnv } from "./schema";

/**
 * Variables of the AI assistant. Kept apart from the core server schema so the rest of the
 * app keeps working when the assistant is not configured. None of them may start with
 * NEXT_PUBLIC_: they are secrets that never reach the browser.
 */
export const aiEnvSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1),
  AI_MODEL: z.string().min(1).default("claude-opus-5-5"),
});

/** Secret that signs the explicit-confirmation tokens (at least 32 characters). */
export const aiConfirmationEnvSchema = z.object({
  AI_CONFIRMATION_SECRET: z.string().min(32),
});

export type AiEnv = z.infer<typeof aiEnvSchema>;

/** Throws EnvValidationError (names only, never values) when the assistant is not configured. */
export function getAiEnv(): AiEnv {
  return parseEnv(
    aiEnvSchema,
    {
      ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
      // An empty value falls back to the default model.
      AI_MODEL: process.env.AI_MODEL || undefined,
    },
    "ai",
  );
}

export function getAiConfirmationSecret(): string {
  return parseEnv(
    aiConfirmationEnvSchema,
    { AI_CONFIRMATION_SECRET: process.env.AI_CONFIRMATION_SECRET },
    "ai-confirmation",
  ).AI_CONFIRMATION_SECRET;
}
