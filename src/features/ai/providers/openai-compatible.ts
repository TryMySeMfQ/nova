import type Anthropic from "@anthropic-ai/sdk";
import type { LlmClient } from "../agent";
import { ProviderError } from "./errors";
import { toGeminiSchema } from "./gemini";

/**
 * Adapter for providers that speak the OpenAI "chat completions" format with tools (Groq today).
 * The agent keeps speaking the Anthropic message format; requests and answers are translated
 * here. Same safety choices as the Gemini adapter: plain `fetch`, the key in a header, errors
 * reduced to a status, and the structured output asked for in the system prompt (the agent
 * validates it and repairs one bad answer).
 */
type ChatToolCall = { id?: string; type?: string; function?: { name?: string; arguments?: string } };
type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[] }
  | { role: "tool"; tool_call_id: string; content: string };
type ChatResponse = {
  id?: string;
  model?: string;
  choices?: { message?: { content?: string | null; tool_calls?: ChatToolCall[] }; finish_reason?: string }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
};
type Block = Record<string, unknown> & { type: string };

const asBlocks = (content: Anthropic.MessageParam["content"]): Block[] =>
  typeof content === "string" ? [{ type: "text", text: content }] : (content as unknown as Block[]);

function systemText(params: Anthropic.MessageCreateParamsNonStreaming): string {
  const system = params.system;
  const base = !system ? "" : typeof system === "string" ? system : system.map((block) => block.text).join("\n");
  const schema = (params.output_config as { format?: { schema?: unknown } } | undefined)?.format?.schema;
  if (!schema) return base;
  return [
    base,
    "",
    "Formato da resposta final: quando for responder ao cliente (sem chamar ferramentas), responda SOMENTE com um objeto JSON, sem markdown e sem texto fora do JSON, que siga este JSON Schema:",
    JSON.stringify(schema),
  ].join("\n");
}

/** Anthropic-shaped conversation -> chat completions messages. */
export function toChatMessages(params: Anthropic.MessageCreateParamsNonStreaming): ChatMessage[] {
  const out: ChatMessage[] = [{ role: "system", content: systemText(params) }];
  for (const message of params.messages) {
    const blocks = asBlocks(message.content);
    if (message.role === "assistant") {
      const text = blocks.filter((b) => b.type === "text").map((b) => String(b.text)).join("");
      const calls = blocks
        .filter((b) => b.type === "tool_use")
        .map((b) => ({ id: String(b.id), type: "function" as const, function: { name: String(b.name), arguments: JSON.stringify(b.input ?? {}) } }));
      if (text || calls.length > 0) out.push({ role: "assistant", content: text || null, ...(calls.length > 0 ? { tool_calls: calls } : {}) });
      continue;
    }
    // Tool results become their own messages and must come right after the call.
    for (const block of blocks.filter((b) => b.type === "tool_result")) {
      const content = typeof block.content === "string" ? block.content : JSON.stringify(block.content);
      out.push({ role: "tool", tool_call_id: String(block.tool_use_id), content: block.is_error ? `Erro: ${content}` : content });
    }
    const text = blocks.filter((b) => b.type === "text").map((b) => String(b.text)).join("\n");
    if (text) out.push({ role: "user", content: text });
  }
  return out;
}

export function toChatRequest(params: Anthropic.MessageCreateParamsNonStreaming, model: string) {
  const tools = (params.tools ?? []) as Anthropic.Tool[];
  return {
    model,
    messages: toChatMessages(params),
    max_completion_tokens: params.max_tokens,
    ...(tools.length > 0
      ? {
          tools: tools.map((tool) => ({
            type: "function",
            function: { name: tool.name, description: tool.description ?? "", parameters: toGeminiSchema(tool.input_schema) },
          })),
        }
      : {}),
  };
}

/** chat completions answer -> Anthropic-shaped message. */
export function fromChatResponse(data: ChatResponse, provider: string, model: string): Anthropic.Message {
  const choice = data.choices?.[0];
  if (!choice?.message) throw new ProviderError(provider, 502, "empty_response");

  const make = (content: Block[], stop: Anthropic.Message["stop_reason"]) =>
    ({
      id: data.id ?? `${provider}-${crypto.randomUUID()}`,
      type: "message",
      role: "assistant",
      model: data.model ?? model,
      content,
      stop_reason: stop,
      stop_sequence: null,
      usage: { input_tokens: data.usage?.prompt_tokens ?? 0, output_tokens: data.usage?.completion_tokens ?? 0 },
    }) as unknown as Anthropic.Message;

  const finish = choice.finish_reason ?? "stop";
  if (finish === "length") return make([], "max_tokens");
  if (finish === "content_filter") return make([], "refusal");
  if (finish !== "stop" && finish !== "tool_calls") throw new ProviderError(provider, 502, `finish_${finish}`);

  const blocks: Block[] = [];
  const text = choice.message.content;
  if (typeof text === "string" && text.length > 0) blocks.push({ type: "text", text });

  for (const call of choice.message.tool_calls ?? []) {
    let input: unknown;
    try {
      input = JSON.parse(call.function?.arguments || "{}");
    } catch {
      // A broken call is the provider's fault: let the next provider try.
      throw new ProviderError(provider, 502, "bad_tool_arguments");
    }
    if (!call.function?.name) throw new ProviderError(provider, 502, "bad_tool_call");
    blocks.push({ type: "tool_use", id: call.id ?? `${provider}_call_${crypto.randomUUID().slice(0, 8)}`, name: call.function.name, input });
  }
  return make(blocks, blocks.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn");
}

export type OpenAiCompatibleOptions = { provider: string; baseUrl: string; apiKey: string; fetchImpl?: typeof fetch };

export function createOpenAiCompatibleClient({ provider, baseUrl, apiKey, fetchImpl = fetch }: OpenAiCompatibleOptions): LlmClient {
  return {
    async create(params, options) {
      let response: Response;
      try {
        response = await fetchImpl(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
          body: JSON.stringify(toChatRequest(params, params.model)),
          signal: options?.signal,
        });
      } catch (error) {
        // Our own deadline aborts the call: let the agent see the abort and report a timeout.
        if (options?.signal?.aborted) throw error;
        throw new ProviderError(provider, 0, "network");
      }
      if (!response.ok) throw new ProviderError(provider, response.status, "http");
      let data: ChatResponse;
      try {
        data = (await response.json()) as ChatResponse;
      } catch {
        throw new ProviderError(provider, 502, "invalid_json");
      }
      return fromChatResponse(data, provider, params.model);
    },
  };
}

export const GROQ_BASE_URL = "https://api.groq.com/openai/v1";
export const createGroqClient = (options: { apiKey: string; fetchImpl?: typeof fetch }) =>
  createOpenAiCompatibleClient({ provider: "groq", baseUrl: GROQ_BASE_URL, ...options });
