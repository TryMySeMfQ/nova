import "server-only";
import { z } from "zod";
import { parseEnv } from "./schema";

/**
 * Variables of the AI assistant. Kept apart from the core server schema so the rest of the
 * app keeps working when the assistant is not configured. None of them may start with
 * NEXT_PUBLIC_: they are secrets that never reach the browser.
 */
export const AI_PROVIDER_NAMES = ["anthropic", "gemini", "groq"] as const;

// "gemini,anthropic" = try Gemini first and fall back to Anthropic when it runs out or fails.
const providerList = z
  .string()
  .default("gemini,groq")
  .transform((value) => [...new Set(value.split(",").map((name) => name.trim().toLowerCase()).filter(Boolean))])
  .pipe(z.array(z.enum(AI_PROVIDER_NAMES)).min(1));

export const aiEnvSchema = z
  .object({
    AI_PROVIDERS: providerList,
    ANTHROPIC_API_KEY: z.string().min(1).optional(),
    AI_MODEL: z.string().min(1).default("claude-opus-5-5"),
    GEMINI_API_KEY: z.string().min(1).optional(),
    // No default on purpose: Gemini model names change often, so it is set from AI Studio's list.
    GEMINI_MODEL: z.string().min(1).optional(),
    // Optional. How much the Gemini model reasons before answering: less is faster. Not every model accepts every
    // level (see the Google docs for yours). Unset = the model's own default.
    GEMINI_THINKING_LEVEL: z.enum(["minimal", "low", "medium", "high"]).optional(),
    GROQ_API_KEY: z.string().min(1).optional(),
    // No default on purpose: model names change; copy one that supports tools from the Groq console.
    GROQ_MODEL: z.string().min(1).optional(),
  })
  .superRefine((env, ctx) => {
    const need = (provider: (typeof AI_PROVIDER_NAMES)[number], key: keyof typeof env) => {
      if (env.AI_PROVIDERS.includes(provider) && !env[key]) {
        ctx.addIssue({ code: "custom", path: [key], message: `${key} is required when AI_PROVIDERS includes ${provider}` });
      }
    };
    need("anthropic", "ANTHROPIC_API_KEY");
    need("gemini", "GEMINI_API_KEY");
    need("gemini", "GEMINI_MODEL");
    need("groq", "GROQ_API_KEY");
    need("groq", "GROQ_MODEL");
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
      // Empty values (a blank line in .env) count as not set.
      AI_PROVIDERS: process.env.AI_PROVIDERS || undefined,
      ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY || undefined,
      AI_MODEL: process.env.AI_MODEL || undefined,
      GEMINI_API_KEY: process.env.GEMINI_API_KEY || undefined,
      GEMINI_MODEL: process.env.GEMINI_MODEL || undefined,
      GEMINI_THINKING_LEVEL: process.env.GEMINI_THINKING_LEVEL || undefined,
      GROQ_API_KEY: process.env.GROQ_API_KEY || undefined,
      GROQ_MODEL: process.env.GROQ_MODEL || undefined,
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
