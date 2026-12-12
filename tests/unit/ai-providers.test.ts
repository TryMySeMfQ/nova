import Anthropic from "@anthropic-ai/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AgentError, runProjectAssistant, type LlmClient } from "@/features/ai/agent";
import { memoryLogger } from "@/features/ai/logger";
import { ProviderError } from "@/features/ai/providers/errors";
import { createFallbackClient, resetFallbackState, shouldFallBack } from "@/features/ai/providers/fallback";
import {
  createGeminiClient,
  fromGeminiResponse,
  GEMINI_RAW,
  toGeminiContents,
  toGeminiRequest,
  toGeminiSchema,
} from "@/features/ai/providers/gemini";
import { aiEnvSchema } from "@/lib/env/ai";
import { CHAT, fakeCatalog, finalAnswer, message, resultJson, scripted, textBlock, toolUse } from "../evals/fake-llm";

type Params = Parameters<LlmClient["create"]>[0];
const params = (over: Partial<Params> = {}): Params =>
  ({ model: "m", max_tokens: 100, system: "Sistema.", messages: [{ role: "user", content: "Oi" }], ...over }) as Params;

beforeEach(() => resetFallbackState());

describe("AI_PROVIDERS configuration", () => {
  it("defaults to the free providers (Gemini, then Groq), never to a paid one", () => {
    const env = aiEnvSchema.parse({ GEMINI_API_KEY: "g", GEMINI_MODEL: "gm", GROQ_API_KEY: "k", GROQ_MODEL: "m" });
    expect(env.AI_PROVIDERS).toEqual(["gemini", "groq"]);
    expect(aiEnvSchema.safeParse({ ANTHROPIC_API_KEY: "k" }).success).toBe(false);
  });

  it("keeps the order, ignores case, spaces and repeats", () => {
    const env = aiEnvSchema.parse({
      AI_PROVIDERS: " Gemini , anthropic,gemini ",
      GEMINI_API_KEY: "g",
      GEMINI_MODEL: "m",
      ANTHROPIC_API_KEY: "a",
    });
    expect(env.AI_PROVIDERS).toEqual(["gemini", "anthropic"]);
  });

  it("asks for the key of every listed provider, and a Gemini model", () => {
    const missing = aiEnvSchema.safeParse({ AI_PROVIDERS: "gemini,anthropic", GEMINI_API_KEY: "g" });
    expect(missing.success).toBe(false);
    const paths = missing.error?.issues.map((issue) => issue.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["GEMINI_MODEL", "ANTHROPIC_API_KEY"]));
  });

  it("works with Gemini alone and rejects unknown providers", () => {
    expect(aiEnvSchema.safeParse({ AI_PROVIDERS: "gemini", GEMINI_API_KEY: "g", GEMINI_MODEL: "m" }).success).toBe(true);
    expect(aiEnvSchema.safeParse({ AI_PROVIDERS: "openai", ANTHROPIC_API_KEY: "a" }).success).toBe(false);
  });
});

describe("Gemini request translation", () => {
  it("keeps only the schema keywords Gemini documents", () => {
    const out = toGeminiSchema({
      $schema: "x",
      type: "object",
      additionalProperties: false,
      properties: { additionalProperties: { type: "string", description: "um campo com esse nome" } },
      required: ["a"],
    });
    expect(out).toEqual({
      type: "object",
      properties: { additionalProperties: { type: "string", description: "um campo com esse nome" } },
      required: ["a"],
    });
  });

  it("builds the system instruction with the output schema, the tools and the token limit", () => {
    const request = toGeminiRequest(
      params({
        tools: [{ name: "get_skill_catalog", description: "Busca.", strict: true, input_schema: { type: "object", additionalProperties: false, properties: {} } }],
        output_config: { format: { type: "json_schema", schema: { type: "object", properties: { status: { type: "string" } } } } },
      } as Partial<Params>),
    );
    expect(request.systemInstruction.parts[0].text).toContain("Sistema.");
    expect(request.systemInstruction.parts[0].text).toContain('"status"');
    expect(request.tools?.[0].functionDeclarations[0]).toEqual({
      name: "get_skill_catalog",
      description: "Busca.",
      parameters: { type: "object", properties: {} },
    });
    expect(request.generationConfig).toEqual({ maxOutputTokens: 100 });
  });

  it("caps the reasoning only when a thinking level is configured", () => {
    // Reasoning tokens count as output and dominated the latency of the final answer (14-29 s for a draft).
    expect(toGeminiRequest(params(), "low").generationConfig).toEqual({ maxOutputTokens: 100, thinkingConfig: { thinkingLevel: "low" } });
    expect("thinkingConfig" in toGeminiRequest(params()).generationConfig).toBe(false);
  });

  it("sends the configured thinking level in the real request body", async () => {
    let body = "";
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      body = String(init.body);
      return new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "ok" }] } }] }), { status: 200 });
    }) as unknown as typeof fetch;
    await createGeminiClient({ apiKey: "g", thinkingLevel: "minimal", fetchImpl }).create(params());
    expect(JSON.parse(body).generationConfig.thinkingConfig).toEqual({ thinkingLevel: "minimal" });
  });

  it("accepts only known GEMINI_THINKING_LEVEL values, and none by default", () => {
    const base = { GEMINI_API_KEY: "g", GEMINI_MODEL: "gm", AI_PROVIDERS: "gemini" };
    expect(aiEnvSchema.parse(base).GEMINI_THINKING_LEVEL).toBeUndefined();
    expect(aiEnvSchema.parse({ ...base, GEMINI_THINKING_LEVEL: "low" }).GEMINI_THINKING_LEVEL).toBe("low");
    expect(aiEnvSchema.safeParse({ ...base, GEMINI_THINKING_LEVEL: "turbo" }).success).toBe(false);
  });

  it("omits tools when there are none", () => {
    expect("tools" in toGeminiRequest(params())).toBe(false);
  });

  it("maps roles to user and model", () => {
    const contents = toGeminiContents([
      { role: "user", content: "Oi" },
      { role: "assistant", content: [{ type: "text", text: "Olá" }] },
    ]);
    expect(contents.map((c) => c.role)).toEqual(["user", "model"]);
    expect(contents[1].parts).toEqual([{ text: "Olá" }]);
  });
});

describe("Gemini response translation", () => {
  const model = "gemini-test";
  type GeminiResponse = Parameters<typeof fromGeminiResponse>[0];
  const reply = (parts: unknown[], finishReason = "STOP") =>
    ({ candidates: [{ content: { parts }, finishReason }] }) as GeminiResponse;

  it("turns text into an end_turn message and sums the tokens", () => {
    const out = fromGeminiResponse(
      { ...reply([{ text: "Olá" }]), usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, thoughtsTokenCount: 3 } } as GeminiResponse,
      model,
    );
    expect(out.stop_reason).toBe("end_turn");
    expect(out.content).toEqual([{ type: "text", text: "Olá" }]);
    expect(out.usage).toMatchObject({ input_tokens: 10, output_tokens: 8 });
  });

  it("turns a function call into a tool_use block that keeps the raw part, signature included", () => {
    const part = { functionCall: { name: "get_skill_catalog", args: { query: "react" }, id: "call-1" }, thoughtSignature: "sig" };
    const out = fromGeminiResponse(reply([part]), model);
    expect(out.stop_reason).toBe("tool_use");
    expect(out.content[0]).toMatchObject({ type: "tool_use", id: "call-1", name: "get_skill_catalog", input: { query: "react" }, [GEMINI_RAW]: part });
  });

  it("invents an id when Gemini sends none, and skips thought summaries", () => {
    const out = fromGeminiResponse(reply([{ text: "pensando", thought: true }, { functionCall: { name: "x" } }]), model);
    expect(out.content).toHaveLength(1);
    expect((out.content[0] as unknown as { id: string }).id).toMatch(/^gemini_call_/);
  });

  it("maps truncation and safety stops", () => {
    expect(fromGeminiResponse(reply([], "MAX_TOKENS"), model).stop_reason).toBe("max_tokens");
    expect(fromGeminiResponse(reply([], "SAFETY"), model).stop_reason).toBe("refusal");
    expect(fromGeminiResponse({ promptFeedback: { blockReason: "SAFETY" } }, model).stop_reason).toBe("refusal");
  });

  it("raises a provider error for malformed calls, so another provider can answer", () => {
    expect(() => fromGeminiResponse(reply([], "MALFORMED_FUNCTION_CALL"), model)).toThrow(ProviderError);
    expect(() => fromGeminiResponse({}, model)).toThrow(ProviderError);
  });

  it("sends a tool round trip back with the raw call part and a functionResponse with its id", () => {
    const call = { functionCall: { name: "get_skill_catalog", args: {}, id: "call-1" }, thoughtSignature: "sig" };
    const assistant = fromGeminiResponse(reply([call]), model);
    const contents = toGeminiContents([
      { role: "user", content: "Oi" },
      { role: "assistant", content: assistant.content },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "call-1", content: "[]" }] },
    ]);
    expect(contents[1]).toEqual({ role: "model", parts: [call] });
    expect(contents[2]).toEqual({ role: "user", parts: [{ functionResponse: { name: "get_skill_catalog", response: { result: "[]" }, id: "call-1" } }] });
  });

  it("marks a failed tool as an error result", () => {
    const assistant = fromGeminiResponse(reply([{ functionCall: { name: "t" } }]), model);
    const id = (assistant.content[0] as unknown as { id: string }).id;
    const contents = toGeminiContents([
      { role: "assistant", content: assistant.content },
      { role: "user", content: [{ type: "tool_result", tool_use_id: id, is_error: true, content: "boom" }] },
    ]);
    expect(contents[1].parts[0].functionResponse?.response).toEqual({ error: "boom" });
  });

  it("replays tool calls made by another provider as plain text", () => {
    const contents = toGeminiContents([
      { role: "assistant", content: [{ type: "tool_use", id: "toolu_1", name: "get_skill_catalog", input: { query: "x" } }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "toolu_1", content: "[]" }] },
    ]);
    expect(contents[0].parts[0].functionCall).toBeUndefined();
    expect(contents[0].parts[0].text).toContain("get_skill_catalog");
    expect(contents[1].parts[0].functionResponse).toBeUndefined();
    expect(contents[1].parts[0].text).toContain("Resultado da ferramenta get_skill_catalog");
  });
});

describe("Gemini HTTP client", () => {
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

  it("calls the model endpoint with the key in a header, never in the URL", async () => {
    const fetchImpl = vi.fn(async () => ok({ candidates: [{ content: { parts: [{ text: "Oi" }] }, finishReason: "STOP" }] }));
    const client = createGeminiClient({ apiKey: "secret-key", fetchImpl: fetchImpl as unknown as typeof fetch });
    const out = await client.create(params({ model: "gemini-x" }));
    expect(out.stop_reason).toBe("end_turn");

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-x:generateContent");
    expect(url).not.toContain("secret-key");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("secret-key");
    expect(String(init.body)).not.toContain("secret-key");
  });

  it("turns HTTP failures into provider errors that carry only the status", async () => {
    const client = createGeminiClient({ apiKey: "k", fetchImpl: (async () => new Response('{"error":{"message":"conteúdo do usuário"}}', { status: 429 })) as typeof fetch });
    const error = await client.create(params()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProviderError);
    expect((error as ProviderError).status).toBe(429);
    expect((error as ProviderError).message).not.toContain("conteúdo");
  });

  it("reports unreachable network as status 0, but lets our own abort through", async () => {
    const down = createGeminiClient({ apiKey: "k", fetchImpl: (async () => Promise.reject(new TypeError("fetch failed"))) as typeof fetch });
    expect(((await down.create(params()).catch((e: unknown) => e)) as ProviderError).status).toBe(0);

    const controller = new AbortController();
    controller.abort();
    const aborted = createGeminiClient({ apiKey: "k", fetchImpl: (async () => Promise.reject(new DOMException("aborted", "AbortError"))) as typeof fetch });
    const error = await aborted.create(params(), { signal: controller.signal }).catch((e: unknown) => e);
    expect(error).not.toBeInstanceOf(ProviderError);
  });

  it("rejects an answer that is not JSON", async () => {
    const client = createGeminiClient({ apiKey: "k", fetchImpl: (async () => new Response("<html>", { status: 200 })) as typeof fetch });
    expect(((await client.create(params()).catch((e: unknown) => e)) as ProviderError).status).toBe(502);
  });
});

describe("fallback between providers", () => {
  const okClient = (text: string, calls: Params[] = []): LlmClient => ({
    async create(p) {
      calls.push(p);
      return message([textBlock(text)], "end_turn");
    },
  });
  const failing = (error: unknown, calls: Params[] = []): LlmClient => ({
    async create(p) {
      calls.push(p);
      throw error;
    },
  });
  const text = (m: Awaited<ReturnType<LlmClient["create"]>>) => (m.content[0] as { text: string }).text;

  it("answers with the next provider when the first runs out of quota, with each one's own model", async () => {
    const firstCalls: Params[] = [];
    const secondCalls: Params[] = [];
    const logger = memoryLogger();
    const client = createFallbackClient(
      [
        { name: "gemini", client: failing(new ProviderError("gemini", 429, "http"), firstCalls), model: "gemini-x" },
        { name: "anthropic", client: okClient("da anthropic", secondCalls), model: "claude-x" },
      ],
      logger,
    );
    expect(text(await client.create(params()))).toBe("da anthropic");
    expect(firstCalls[0].model).toBe("gemini-x");
    expect(secondCalls[0].model).toBe("claude-x");
    expect(logger.events.find((e) => e.name === "ai.provider.fallback")?.fields).toMatchObject({ provider: "gemini", status: 429, next: "anthropic" });
  });

  it("lets a provider rest after a failure, so the next messages go straight to the other one", async () => {
    const firstCalls: Params[] = [];
    let now = 1_000;
    const client = createFallbackClient(
      [
        { name: "gemini", client: failing(new ProviderError("gemini", 401, "http"), firstCalls), model: "g" },
        { name: "anthropic", client: okClient("ok"), model: "c" },
      ],
      undefined,
      () => now,
    );
    await client.create(params());
    await client.create(params());
    expect(firstCalls).toHaveLength(1);
    now += 6 * 60_000; // the rest is over: it is tried again
    await client.create(params());
    expect(firstCalls).toHaveLength(2);
  });

  it("does not hide our own bugs: a plain 400 is thrown, not retried elsewhere", async () => {
    const secondCalls: Params[] = [];
    const client = createFallbackClient([
      { name: "gemini", client: failing(new ProviderError("gemini", 400, "http")), model: "g" },
      { name: "anthropic", client: okClient("ok", secondCalls), model: "c" },
    ]);
    await expect(client.create(params())).rejects.toBeInstanceOf(ProviderError);
    expect(secondCalls).toHaveLength(0);
  });

  it("never retries after our own deadline", async () => {
    const controller = new AbortController();
    controller.abort();
    const secondCalls: Params[] = [];
    const client = createFallbackClient([
      { name: "gemini", client: failing(new ProviderError("gemini", 0, "network")), model: "g" },
      { name: "anthropic", client: okClient("ok", secondCalls), model: "c" },
    ]);
    await expect(client.create(params(), { signal: controller.signal })).rejects.toBeInstanceOf(ProviderError);
    expect(secondCalls).toHaveLength(0);
  });

  it("throws the last error when every provider fails, trying each at most once", async () => {
    const a: Params[] = [];
    const b: Params[] = [];
    const client = createFallbackClient([
      { name: "gemini", client: failing(new ProviderError("gemini", 429, "http"), a), model: "g" },
      { name: "anthropic", client: failing(new ProviderError("anthropic", 503, "http"), b), model: "c" },
    ]);
    await expect(client.create(params())).rejects.toMatchObject({ status: 503 });
    expect([a.length, b.length]).toEqual([1, 1]);
    // Both are resting now, but a request still tries them rather than fail without trying.
    await expect(client.create(params())).rejects.toBeInstanceOf(ProviderError);
    expect([a.length, b.length]).toEqual([2, 2]);
  });

  it("removes Gemini-only markers before the history goes to Anthropic", async () => {
    const seen: Params[] = [];
    const client = createFallbackClient([{ name: "anthropic", client: okClient("ok", seen), model: "c" }]);
    await client.create(
      params({
        messages: [
          { role: "user", content: "Oi" },
          { role: "assistant", content: [{ type: "tool_use", id: "t", name: "n", input: {}, [GEMINI_RAW]: { thoughtSignature: "s" } }] as never },
        ],
      }),
    );
    expect(JSON.stringify(seen[0].messages)).not.toContain(GEMINI_RAW);
    expect(JSON.stringify(seen[0].messages)).toContain('"tool_use"');
  });

  it("recognises which errors another provider can fix", () => {
    expect(shouldFallBack(new ProviderError("gemini", 429, "http"))).toBe(true);
    expect(shouldFallBack(new ProviderError("gemini", 503, "http"))).toBe(true);
    expect(shouldFallBack(new ProviderError("gemini", 404, "http"))).toBe(true);
    expect(shouldFallBack(new ProviderError("gemini", 400, "http"))).toBe(false);
    expect(shouldFallBack(Anthropic.APIError.generate(429, { message: "rate limited" }, undefined, new Headers()))).toBe(true);
    expect(shouldFallBack(Anthropic.APIError.generate(400, { message: "Your credit balance is too low to access the API." }, undefined, new Headers()))).toBe(true);
    expect(shouldFallBack(Anthropic.APIError.generate(400, { message: "messages: invalid" }, undefined, new Headers()))).toBe(false);
    expect(shouldFallBack(new Error("bug"))).toBe(false);
  });
});

describe("the agent with the fallback client", () => {
  it("finishes the run with the second provider when the first is out of quota", async () => {
    const second = scripted([finalAnswer()]);
    const client = createFallbackClient([
      { name: "gemini", client: { create: async () => Promise.reject(new ProviderError("gemini", 429, "http")) }, model: "g" },
      { name: "anthropic", client: second.client, model: "c" },
    ]);
    const result = await runProjectAssistant(CHAT(), { client, catalog: fakeCatalog().reader, logger: memoryLogger() });
    expect(result.status).toBe("draft_ready");
    expect(second.calls).toHaveLength(1);
  });

  it("runs a tool round trip entirely on Gemini through the real adapter", async () => {
    const bodies: { contents: { role: string; parts: Record<string, unknown>[] }[] }[] = [];
    const answers = [
      { candidates: [{ content: { parts: [{ functionCall: { name: "get_skill_catalog", args: { query: "flutter" }, id: "c1" }, thoughtSignature: "sig" }] }, finishReason: "STOP" }] },
      { candidates: [{ content: { parts: [{ text: resultJson() }] }, finishReason: "STOP" }] },
    ];
    const fetchImpl = vi.fn(async (_url: unknown, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify(answers[bodies.length - 1]), { status: 200 });
    });
    const client = createFallbackClient([
      { name: "gemini", client: createGeminiClient({ apiKey: "k", fetchImpl: fetchImpl as unknown as typeof fetch }), model: "g" },
    ]);
    const catalog = fakeCatalog();
    const result = await runProjectAssistant(CHAT(), { client, catalog: catalog.reader, logger: memoryLogger() });

    expect(result.status).toBe("draft_ready");
    expect(catalog.calls).toEqual([{ query: "flutter" }]);
    // The second request carries the model's own call part (with its signature) and our answer to it.
    const second = bodies[1].contents;
    expect(second[1]).toEqual({ role: "model", parts: [{ functionCall: { name: "get_skill_catalog", args: { query: "flutter" }, id: "c1" }, thoughtSignature: "sig" }] });
    expect(second[2].parts[0]).toMatchObject({ functionResponse: { name: "get_skill_catalog", id: "c1" } });
  });

  it("reports an unavailable assistant, not a crash, when every provider is out", async () => {
    const client = createFallbackClient([
      { name: "gemini", client: { create: async () => Promise.reject(new ProviderError("gemini", 429, "http")) }, model: "g" },
      { name: "anthropic", client: { create: async () => Promise.reject(new ProviderError("anthropic", 529, "http")) }, model: "c" },
    ]);
    const error = await runProjectAssistant(CHAT(), { client, catalog: fakeCatalog().reader, logger: memoryLogger() }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AgentError);
    expect((error as AgentError).code).toBe("llm_unavailable");
  });

  it("reports misconfigured credentials as such", async () => {
    const client = createFallbackClient([
      { name: "gemini", client: { create: async () => Promise.reject(new ProviderError("gemini", 403, "http")) }, model: "g" },
    ]);
    const error = await runProjectAssistant(CHAT(), { client, catalog: fakeCatalog().reader, logger: memoryLogger() }).catch((e: unknown) => e);
    expect((error as AgentError).code).toBe("llm_misconfigured");
  });

  it("is not tied to a tool: toolUse and message helpers still build valid Anthropic messages", () => {
    expect(message([toolUse("t", "n", {})], "tool_use").stop_reason).toBe("tool_use");
  });
});
