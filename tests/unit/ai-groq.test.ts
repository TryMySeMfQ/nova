import { beforeEach, describe, expect, it, vi } from "vitest";
import { runProjectAssistant, type LlmClient } from "@/features/ai/agent";
import { memoryLogger } from "@/features/ai/logger";
import { ProviderError } from "@/features/ai/providers/errors";
import { createFallbackClient, resetFallbackState } from "@/features/ai/providers/fallback";
import { createGeminiClient } from "@/features/ai/providers/gemini";
import {
  createGroqClient,
  fromChatResponse,
  GROQ_BASE_URL,
  toChatMessages,
  toChatRequest,
} from "@/features/ai/providers/openai-compatible";
import { aiEnvSchema } from "@/lib/env/ai";
import { CHAT, fakeCatalog, resultJson } from "../evals/fake-llm";

type Params = Parameters<LlmClient["create"]>[0];
type ChatResponse = Parameters<typeof fromChatResponse>[0];
const params = (over: Partial<Params> = {}): Params =>
  ({ model: "m", max_tokens: 100, system: "Sistema.", messages: [{ role: "user", content: "Oi" }], ...over }) as Params;
const choice = (message: object, finish_reason = "stop") => ({ choices: [{ message, finish_reason }] }) as ChatResponse;

beforeEach(() => resetFallbackState());

describe("Groq configuration", () => {
  it("accepts groq with its key and model, in any order with other providers", () => {
    const env = aiEnvSchema.parse({ AI_PROVIDERS: "gemini,groq", GEMINI_API_KEY: "g", GEMINI_MODEL: "gm", GROQ_API_KEY: "k", GROQ_MODEL: "m" });
    expect(env.AI_PROVIDERS).toEqual(["gemini", "groq"]);
  });
  it("asks for the Groq key and model when groq is listed", () => {
    const result = aiEnvSchema.safeParse({ AI_PROVIDERS: "groq" });
    expect(result.error?.issues.map((i) => i.path[0])).toEqual(expect.arrayContaining(["GROQ_API_KEY", "GROQ_MODEL"]));
  });
  it("does not need an Anthropic key when Anthropic is not listed", () => {
    expect(aiEnvSchema.safeParse({ AI_PROVIDERS: "gemini,groq", GEMINI_API_KEY: "g", GEMINI_MODEL: "gm", GROQ_API_KEY: "k", GROQ_MODEL: "m" }).success).toBe(true);
  });
});

describe("chat completions request translation", () => {
  it("puts the system prompt and the output schema first, and declares the tools", () => {
    const request = toChatRequest(
      params({
        tools: [{ name: "get_skill_catalog", description: "Busca.", strict: true, input_schema: { type: "object", additionalProperties: false, properties: {} } }],
        output_config: { format: { type: "json_schema", schema: { type: "object", properties: { status: { type: "string" } } } } },
      } as Partial<Params>),
      "llama-x",
    );
    expect(request.model).toBe("llama-x");
    expect(request.max_completion_tokens).toBe(100);
    expect(request.messages[0].role).toBe("system");
    expect(request.messages[0].content).toContain("Sistema.");
    expect(request.messages[0].content).toContain('"status"');
    expect(request.tools).toEqual([{ type: "function", function: { name: "get_skill_catalog", description: "Busca.", parameters: { type: "object", properties: {} } } }]);
  });

  it("omits tools when there are none", () => {
    expect("tools" in toChatRequest(params(), "m")).toBe(false);
  });

  it("sends a tool round trip as assistant tool_calls followed by tool messages", () => {
    const messages = toChatMessages(
      params({
        messages: [
          { role: "user", content: "Oi" },
          { role: "assistant", content: [{ type: "text", text: "Vou buscar." }, { type: "tool_use", id: "c1", name: "get_skill_catalog", input: { query: "react" } }] as never },
          { role: "user", content: [{ type: "tool_result", tool_use_id: "c1", content: "[]" }] },
        ],
      }),
    );
    expect(messages.map((m) => m.role)).toEqual(["system", "user", "assistant", "tool"]);
    expect(messages[2]).toEqual({
      role: "assistant",
      content: "Vou buscar.",
      tool_calls: [{ id: "c1", type: "function", function: { name: "get_skill_catalog", arguments: '{"query":"react"}' } }],
    });
    expect(messages[3]).toEqual({ role: "tool", tool_call_id: "c1", content: "[]" });
  });

  it("marks a failed tool as an error and gives an assistant call without text a null content", () => {
    const messages = toChatMessages(
      params({
        messages: [
          { role: "assistant", content: [{ type: "tool_use", id: "c1", name: "t", input: {} }] as never },
          { role: "user", content: [{ type: "tool_result", tool_use_id: "c1", is_error: true, content: "boom" }] },
        ],
      }),
    );
    expect(messages[1]).toMatchObject({ role: "assistant", content: null });
    expect(messages[2]).toEqual({ role: "tool", tool_call_id: "c1", content: "Erro: boom" });
  });
});

describe("chat completions answer translation", () => {
  it("turns text into end_turn and reads the usage", () => {
    const out = fromChatResponse({ ...choice({ content: "Olá" }), usage: { prompt_tokens: 12, completion_tokens: 4 } }, "groq", "m");
    expect(out.stop_reason).toBe("end_turn");
    expect(out.content).toEqual([{ type: "text", text: "Olá" }]);
    expect(out.usage).toMatchObject({ input_tokens: 12, output_tokens: 4 });
  });

  it("turns tool calls into tool_use blocks with parsed input", () => {
    const out = fromChatResponse(
      choice({ content: null, tool_calls: [{ id: "call_1", type: "function", function: { name: "get_skill_catalog", arguments: '{"query":"flutter"}' } }] }, "tool_calls"),
      "groq",
      "m",
    );
    expect(out.stop_reason).toBe("tool_use");
    expect(out.content[0]).toMatchObject({ type: "tool_use", id: "call_1", name: "get_skill_catalog", input: { query: "flutter" } });
  });

  it("maps truncation and filtering", () => {
    expect(fromChatResponse(choice({ content: "x" }, "length"), "groq", "m").stop_reason).toBe("max_tokens");
    expect(fromChatResponse(choice({ content: "x" }, "content_filter"), "groq", "m").stop_reason).toBe("refusal");
  });

  it("raises a provider error for broken tool arguments, empty answers and unknown stops", () => {
    const broken = choice({ tool_calls: [{ id: "c", function: { name: "t", arguments: "{oops" } }] }, "tool_calls");
    expect(() => fromChatResponse(broken, "groq", "m")).toThrow(ProviderError);
    expect(() => fromChatResponse({}, "groq", "m")).toThrow(ProviderError);
    expect(() => fromChatResponse(choice({ content: "x" }, "weird"), "groq", "m")).toThrow(ProviderError);
  });
});

describe("Groq HTTP client", () => {
  it("posts to the chat completions endpoint with the key as a bearer token, never in the URL or body", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(choice({ content: "Oi" })), { status: 200 }));
    const client = createGroqClient({ apiKey: "secret-key", fetchImpl: fetchImpl as unknown as typeof fetch });
    expect((await client.create(params({ model: "llama-x" }))).stop_reason).toBe("end_turn");

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${GROQ_BASE_URL}/chat/completions`);
    expect(url).not.toContain("secret-key");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer secret-key");
    expect(String(init.body)).not.toContain("secret-key");
    expect(JSON.parse(String(init.body)).model).toBe("llama-x");
  });

  it("reduces failures to a status and lets our own abort through", async () => {
    const limited = createGroqClient({ apiKey: "k", fetchImpl: (async () => new Response('{"error":{"message":"texto do usuário"}}', { status: 429 })) as typeof fetch });
    const error = (await limited.create(params()).catch((e: unknown) => e)) as ProviderError;
    expect(error).toBeInstanceOf(ProviderError);
    expect([error.provider, error.status]).toEqual(["groq", 429]);
    expect(error.message).not.toContain("texto");

    const down = createGroqClient({ apiKey: "k", fetchImpl: (async () => Promise.reject(new TypeError("fetch failed"))) as typeof fetch });
    expect(((await down.create(params()).catch((e: unknown) => e)) as ProviderError).status).toBe(0);

    const controller = new AbortController();
    controller.abort();
    const aborted = createGroqClient({ apiKey: "k", fetchImpl: (async () => Promise.reject(new DOMException("aborted", "AbortError"))) as typeof fetch });
    expect(await aborted.create(params(), { signal: controller.signal }).catch((e: unknown) => e)).not.toBeInstanceOf(ProviderError);
  });
});

describe("Gemini then Groq", () => {
  const catalogCall = { functionCall: { name: "get_skill_catalog", args: { query: "flutter" }, id: "g1" }, thoughtSignature: "sig" };
  const geminiAnswer = (parts: unknown[]) => new Response(JSON.stringify({ candidates: [{ content: { parts }, finishReason: "STOP" }] }), { status: 200 });

  it("answers with Groq when Gemini is out of quota, and records the switch", async () => {
    const logger = memoryLogger();
    const groqFetch = vi.fn(async () => new Response(JSON.stringify(choice({ content: resultJson() })), { status: 200 }));
    const client = createFallbackClient(
      [
        { name: "gemini", client: createGeminiClient({ apiKey: "g", fetchImpl: (async () => new Response("{}", { status: 429 })) as typeof fetch }), model: "gm" },
        { name: "groq", client: createGroqClient({ apiKey: "k", fetchImpl: groqFetch as unknown as typeof fetch }), model: "llama-x" },
      ],
      logger,
    );
    const result = await runProjectAssistant(CHAT(), { client, catalog: fakeCatalog().reader, logger });
    expect(result.status).toBe("draft_ready");
    expect(JSON.parse(String((groqFetch.mock.calls[0] as unknown as [string, RequestInit])[1].body)).model).toBe("llama-x");
    expect(logger.events.find((e) => e.name === "ai.provider.fallback")?.fields).toMatchObject({ provider: "gemini", status: 429, next: "groq" });
  });

  it("switches in the middle of a run: Groq receives Gemini's tool call without Gemini-only fields", async () => {
    let geminiCalls = 0;
    const geminiFetch = async () => {
      geminiCalls += 1;
      // First call: a tool call. Second call: quota gone.
      return geminiCalls === 1 ? geminiAnswer([catalogCall]) : new Response("{}", { status: 429 });
    };
    const groqBodies: { messages: { role: string; tool_calls?: unknown[] }[] }[] = [];
    const groqFetch = async (_url: unknown, init?: RequestInit) => {
      groqBodies.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify(choice({ content: resultJson() })), { status: 200 });
    };
    const client = createFallbackClient([
      { name: "gemini", client: createGeminiClient({ apiKey: "g", fetchImpl: geminiFetch as unknown as typeof fetch }), model: "gm" },
      { name: "groq", client: createGroqClient({ apiKey: "k", fetchImpl: groqFetch as unknown as typeof fetch }), model: "llama-x" },
    ]);
    const catalog = fakeCatalog();
    const result = await runProjectAssistant(CHAT(), { client, catalog: catalog.reader, logger: memoryLogger() });

    expect(result.status).toBe("draft_ready");
    expect(catalog.calls).toEqual([{ query: "flutter" }]);
    const sent = groqBodies[0].messages;
    expect(sent.map((m) => m.role)).toEqual(["system", "user", "assistant", "tool"]);
    expect(JSON.stringify(sent)).not.toContain("thoughtSignature");
    expect(JSON.stringify(sent)).not.toContain("_gemini");
    expect(sent[2].tool_calls).toHaveLength(1);
  });

  it("switches the other way: Gemini gets Groq's tool call as plain text", async () => {
    let groqCalls = 0;
    const groqFetch = async () => {
      groqCalls += 1;
      return groqCalls === 1
        ? new Response(JSON.stringify(choice({ content: null, tool_calls: [{ id: "q1", type: "function", function: { name: "get_skill_catalog", arguments: '{"query":"react"}' } }] }, "tool_calls")), { status: 200 })
        : new Response("{}", { status: 503 });
    };
    const geminiBodies: { contents: { parts: Record<string, unknown>[] }[] }[] = [];
    const geminiFetch = async (_url: unknown, init?: RequestInit) => {
      geminiBodies.push(JSON.parse(String(init?.body)));
      return geminiAnswer([{ text: resultJson() }]);
    };
    const client = createFallbackClient([
      { name: "groq", client: createGroqClient({ apiKey: "k", fetchImpl: groqFetch as unknown as typeof fetch }), model: "llama-x" },
      { name: "gemini", client: createGeminiClient({ apiKey: "g", fetchImpl: geminiFetch as unknown as typeof fetch }), model: "gm" },
    ]);
    const result = await runProjectAssistant(CHAT(), { client, catalog: fakeCatalog().reader, logger: memoryLogger() });

    expect(result.status).toBe("draft_ready");
    const parts = geminiBodies[0].contents.flatMap((c) => c.parts);
    expect(parts.some((p) => p.functionCall || p.functionResponse)).toBe(false);
    expect(JSON.stringify(parts)).toContain("get_skill_catalog");
  });
});
