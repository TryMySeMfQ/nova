import Anthropic from "@anthropic-ai/sdk";
import type { LlmClient } from "../agent";
import type { AiLogger } from "../logger";
import { ProviderError } from "./errors";
import { GEMINI_RAW } from "./gemini";

export type ProviderEntry = { name: string; client: LlmClient; model: string };

/** A provider that failed for a reason that will last (quota, credentials, model) rests longer. */
const LONG_REST_MS = 5 * 60_000;
const SHORT_REST_MS = 30_000;

// Shared by every request of this server instance, so a provider that ran out of quota is not
// tried (and waited for) on every single message.
const restingUntil = new Map<string, number>();

export function resetFallbackState() {
  restingUntil.clear();
}

type Failure = { status: number; message: string };

function describe(error: unknown): Failure | null {
  if (error instanceof ProviderError) return { status: error.status, message: error.kind };
  if (error instanceof Anthropic.APIConnectionError) return { status: 0, message: "network" };
  if (error instanceof Anthropic.APIError) {
    return { status: typeof error.status === "number" ? error.status : 0, message: String(error.message ?? "") };
  }
  return null;
}

/**
 * Whether another provider can help. Quota, rate limit, bad credentials, a missing model and
 * outages can; a 400 from our own request (a bug) cannot. The Anthropic API reports an empty
 * balance as a 400, so that one case is recognised by its message.
 */
export function shouldFallBack(error: unknown): boolean {
  const failure = describe(error);
  if (!failure) return false;
  const { status, message } = failure;
  if (status === 0 || status >= 500) return true;
  if ([401, 402, 403, 404, 408, 409, 429].includes(status)) return true;
  return status === 400 && /credit balance|billing|quota/i.test(message);
}

const restFor = (status: number) => (status === 0 || status >= 500 || status === 408 || status === 429 ? SHORT_REST_MS : LONG_REST_MS);

/** Removes what only Gemini understands before the history goes to any other provider. */
function withoutGeminiMarkers(messages: Anthropic.MessageParam[]): Anthropic.MessageParam[] {
  return messages.map((message) => {
    if (typeof message.content === "string") return message;
    const content = (message.content as unknown as Record<string, unknown>[]).map((block) =>
      Object.fromEntries(Object.entries(block).filter(([key]) => key !== GEMINI_RAW)),
    );
    return { ...message, content } as unknown as Anthropic.MessageParam;
  });
}

/**
 * Tries the providers in order. A provider that fails for a reason another one can fix is put
 * to rest and the next one answers the SAME request, so the person never sees the switch.
 * Each provider is tried at most once per call. Our own deadline (abort) is never retried.
 */
export function createFallbackClient(entries: ProviderEntry[], logger?: AiLogger, now: () => number = Date.now): LlmClient {
  return {
    async create(params, options) {
      const rested = (entry: ProviderEntry) => (restingUntil.get(entry.name) ?? 0) > now();
      const ready = entries.filter((entry) => !rested(entry));
      // If every provider is resting, try them all anyway rather than fail without trying.
      const order = ready.length > 0 ? ready : entries;

      let last: unknown;
      for (const [index, entry] of order.entries()) {
        const request = {
          ...params,
          model: entry.model,
          messages: entry.name === "gemini" ? params.messages : withoutGeminiMarkers(params.messages),
        };
        try {
          return await entry.client.create(request, options);
        } catch (error) {
          if (options?.signal?.aborted || !shouldFallBack(error)) throw error;
          last = error;
          const status = describe(error)?.status ?? 0;
          restingUntil.set(entry.name, now() + restFor(status));
          const next = order[index + 1];
          logger?.event("ai.provider.fallback", { provider: entry.name, status, next: next?.name });
        }
      }
      throw last;
    },
  };
}
