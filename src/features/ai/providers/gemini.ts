import type Anthropic from "@anthropic-ai/sdk";
import type { LlmClient } from "../agent";
import { ProviderError } from "./errors";

/**
 * Adapter that lets the agent talk to Google Gemini while it keeps speaking the Anthropic
 * message format. Requests are translated to `generateContent` and answers are translated back.
 *
 * Choices that keep it safe without a live API to test against:
 * - Plain `fetch`, no SDK: no new dependency.
 * - Structured output is asked for in the system prompt and validated by the agent (which already
 *   repairs one bad answer), instead of the provider's JSON mode, whose combination with tools
 *   differs between models.
 * - Each Gemini part is stored verbatim on the block it produced (`_gemini`) and sent back
 *   unchanged, so thought signatures never get lost or misplaced.
 * - Tool calls made by ANOTHER provider (after a fallback in the middle of a run) are replayed
 *   to Gemini as plain text, because Gemini checks the signatures of calls it did not make.
 */
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

type GeminiPart = {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: { name: string; args?: Record<string, unknown>; id?: string };
  functionResponse?: { name: string; response: Record<string, unknown>; id?: string };
};
type GeminiContent = { role: "user" | "model"; parts: GeminiPart[] };
type GeminiResponse = {
  candidates?: { content?: { parts?: GeminiPart[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
  modelVersion?: string;
  responseId?: string;
};

/** Marker added to the blocks this adapter produces. Other providers must never receive it. */
export const GEMINI_RAW = "_gemini";
type Block = Record<string, unknown> & { type: string };

const SCHEMA_KEYS = new Set([
  "type", "format", "description", "nullable", "enum", "items", "properties", "required",
  "minItems", "maxItems", "minimum", "maximum", "minLength", "maxLength", "pattern",
]);

/** Keeps only the JSON Schema keywords Gemini documents (drops additionalProperties, $schema, strict...). */
export function toGeminiSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(toGeminiSchema);
  if (typeof schema !== "object" || schema === null) return schema;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(schema)) {
    if (key === "properties" && typeof value === "object" && value !== null) {
      // Property NAMES are free; only the schema under each name is filtered.
      out.properties = Object.fromEntries(Object.entries(value).map(([name, sub]) => [name, toGeminiSchema(sub)]));
    } else if (SCHEMA_KEYS.has(key)) {
      out[key] = key === "items" ? toGeminiSchema(value) : value;
    }
  }
  return out;
}

function systemText(system: Anthropic.MessageCreateParams["system"]): string {
  if (!system) return "";
  if (typeof system === "string") return system;
  return system.map((block) => block.text).join("\n");
}

function outputInstruction(params: Anthropic.MessageCreateParamsNonStreaming): string {
  const schema = (params.output_config as { format?: { schema?: unknown } } | undefined)?.format?.schema;
  if (!schema) return "";
  return [
    "",
    "Formato da resposta final: quando for responder ao cliente (sem chamar ferramentas), responda SOMENTE com um objeto JSON, sem markdown e sem texto fora do JSON, que siga este JSON Schema:",
    JSON.stringify(schema),
  ].join("\n");
}

const asBlocks = (content: Anthropic.MessageParam["content"]): Block[] =>
  typeof content === "string" ? [{ type: "text", text: content }] : (content as unknown as Block[]);

/** Anthropic-shaped conversation -> Gemini `contents`. */
export function toGeminiContents(messages: Anthropic.MessageParam[]): GeminiContent[] {
  // Which tool calls came from Gemini itself (they carry their raw part) and what each one is called.
  const native = new Map<string, string>();
  const foreign = new Map<string, string>();
  for (const message of messages) {
    if (message.role !== "assistant") continue;
    for (const block of asBlocks(message.content)) {
      if (block.type !== "tool_use") continue;
      (block[GEMINI_RAW] ? native : foreign).set(String(block.id), String(block.name));
    }
  }

  const contents: GeminiContent[] = [];
  for (const message of messages) {
    const parts: GeminiPart[] = [];
    for (const block of asBlocks(message.content)) {
      if (block.type === "text" && typeof block.text === "string") {
        // An assistant text produced by Gemini keeps its raw part (signature included).
        parts.push((block[GEMINI_RAW] as GeminiPart | undefined) ?? { text: block.text });
      } else if (block.type === "tool_use") {
        const raw = block[GEMINI_RAW] as GeminiPart | undefined;
        parts.push(raw ?? { text: `[A ferramenta ${String(block.name)} foi chamada com ${JSON.stringify(block.input)}]` });
      } else if (block.type === "tool_result") {
        const id = String(block.tool_use_id);
        const content = typeof block.content === "string" ? block.content : JSON.stringify(block.content);
        const key = block.is_error ? "error" : "result";
        if (native.has(id)) {
          const raw = findRawCall(messages, id);
          parts.push({ functionResponse: { name: native.get(id)!, response: { [key]: content }, ...(raw?.id ? { id: raw.id } : {}) } });
        } else {
          parts.push({ text: `[Resultado da ferramenta ${foreign.get(id) ?? ""}${block.is_error ? " (erro)" : ""}: ${content}]` });
        }
      }
      // Any other block type (thinking, ...) is provider-specific and is not replayed.
    }
    if (parts.length > 0) contents.push({ role: message.role === "assistant" ? "model" : "user", parts });
  }
  return contents;
}

function findRawCall(messages: Anthropic.MessageParam[], id: string): { id?: string } | undefined {
  for (const message of messages) {
    for (const block of asBlocks(message.content)) {
      if (block.type === "tool_use" && String(block.id) === id) {
        return (block[GEMINI_RAW] as GeminiPart | undefined)?.functionCall;
      }
    }
  }
  return undefined;
}

export type GeminiThinkingLevel = "minimal" | "low" | "medium" | "high";

export function toGeminiRequest(params: Anthropic.MessageCreateParamsNonStreaming, thinkingLevel?: GeminiThinkingLevel) {
  const tools = (params.tools ?? []) as Anthropic.Tool[];
  return {
    systemInstruction: { parts: [{ text: systemText(params.system) + outputInstruction(params) }] },
    contents: toGeminiContents(params.messages),
    ...(tools.length > 0
      ? {
          tools: [
            {
              functionDeclarations: tools.map((tool) => ({
                name: tool.name,
                description: tool.description ?? "",
                parameters: toGeminiSchema(tool.input_schema),
              })),
            },
          ],
        }
      : {}),
    generationConfig: {
      maxOutputTokens: params.max_tokens,
      // Reasoning tokens count as output and dominate the latency of the final answer, so it can be capped.
      ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
    },
  };
}

const REFUSAL_FINISH = new Set(["SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII", "LANGUAGE"]);

/** Gemini answer -> Anthropic-shaped message. */
export function fromGeminiResponse(data: GeminiResponse, model: string): Anthropic.Message {
  const usage = {
    input_tokens: data.usageMetadata?.promptTokenCount ?? 0,
    output_tokens: (data.usageMetadata?.candidatesTokenCount ?? 0) + (data.usageMetadata?.thoughtsTokenCount ?? 0),
  };
  const make = (content: Block[], stop: Anthropic.Message["stop_reason"]) =>
    ({
      id: data.responseId ?? `gemini-${crypto.randomUUID()}`,
      type: "message",
      role: "assistant",
      model: data.modelVersion ?? model,
      content,
      stop_reason: stop,
      stop_sequence: null,
      usage,
    }) as unknown as Anthropic.Message;

  const candidate = data.candidates?.[0];
  if (!candidate) {
    if (data.promptFeedback?.blockReason) return make([], "refusal");
    throw new ProviderError("gemini", 502, "empty_response");
  }

  const finish = candidate.finishReason ?? "STOP";
  if (REFUSAL_FINISH.has(finish)) return make([], "refusal");
  if (finish === "MAX_TOKENS") return make([], "max_tokens");
  // A malformed call, a missing signature or an unexpected tool: another provider may do better.
  if (finish !== "STOP") throw new ProviderError("gemini", 502, `finish_${finish.toLowerCase()}`);

  const blocks: Block[] = [];
  let calls = 0;
  for (const part of candidate.content?.parts ?? []) {
    if (part.thought) continue; // thought summaries are not part of the answer
    if (part.functionCall) {
      calls += 1;
      blocks.push({
        type: "tool_use",
        id: part.functionCall.id ?? `gemini_call_${crypto.randomUUID().slice(0, 8)}`,
        name: part.functionCall.name,
        input: part.functionCall.args ?? {},
        [GEMINI_RAW]: part,
      });
    } else if (typeof part.text === "string") {
      blocks.push({ type: "text", text: part.text, ...(part.thoughtSignature ? { [GEMINI_RAW]: part } : {}) });
    }
  }
  return make(blocks, calls > 0 ? "tool_use" : "end_turn");
}

export type GeminiOptions = { apiKey: string; thinkingLevel?: GeminiThinkingLevel; fetchImpl?: typeof fetch };

/** The `model` of each request is chosen by the caller; the API key travels in a header. */
export function createGeminiClient({ apiKey, thinkingLevel, fetchImpl = fetch }: GeminiOptions): LlmClient {
  return {
    async create(params, options) {
      let response: Response;
      try {
        response = await fetchImpl(`${ENDPOINT}/${encodeURIComponent(params.model)}:generateContent`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify(toGeminiRequest(params, thinkingLevel)),
          signal: options?.signal,
        });
      } catch (error) {
        // Our own deadline aborts the call: let the agent see the abort and report a timeout.
        if (options?.signal?.aborted) throw error;
        throw new ProviderError("gemini", 0, "network");
      }
      if (!response.ok) throw new ProviderError("gemini", response.status, "http");
      let data: GeminiResponse;
      try {
        data = (await response.json()) as GeminiResponse;
      } catch {
        throw new ProviderError("gemini", 502, "invalid_json");
      }
      return fromGeminiResponse(data, params.model);
    },
  };
}
