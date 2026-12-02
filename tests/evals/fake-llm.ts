import type Anthropic from "@anthropic-ai/sdk";
import type { LlmClient } from "@/features/ai/agent";
import type { CatalogSkill, SkillCatalogReader } from "@/features/ai/tools";

/**
 * A scripted model for evals: it replays fixed answers, so every eval is deterministic, free
 * and runs in CI. It records the requests the agent sent, so evals can inspect them.
 */
export type Step = Anthropic.Message | Error | ((params: Anthropic.MessageCreateParamsNonStreaming) => Anthropic.Message);

export function scripted(steps: Step[], { repeatLast = false }: { repeatLast?: boolean } = {}) {
  const calls: Anthropic.MessageCreateParamsNonStreaming[] = [];
  const client: LlmClient = {
    async create(params) {
      // JSON copy: the request carries a function (the Zod parser) that structuredClone rejects.
      calls.push(JSON.parse(JSON.stringify(params)));
      const index = Math.min(calls.length - 1, steps.length - 1);
      if (calls.length > steps.length && !repeatLast) throw new Error("the scripted model ran out of answers");
      const step = steps[index];
      if (step instanceof Error) throw step;
      return typeof step === "function" ? step(params) : step;
    },
  };
  return { client, calls };
}

export function message(
  content: unknown[],
  stopReason: Anthropic.Message["stop_reason"],
  usage = { input_tokens: 200, output_tokens: 100 },
): Anthropic.Message {
  return {
    id: "msg_eval",
    type: "message",
    role: "assistant",
    model: "claude-opus-5-5",
    content,
    stop_reason: stopReason,
    stop_sequence: null,
    usage,
  } as unknown as Anthropic.Message;
}

export const textBlock = (text: string) => ({ type: "text", text, citations: null });
export const toolUse = (id: string, name: string, input: unknown) => ({ type: "tool_use", id, name, input });

/** A final answer that satisfies the output schema. Override fields per eval. */
export function resultJson(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    status: "draft_ready",
    message: "Preparei um rascunho. Revise os campos antes de salvar.",
    questions: [],
    title: "Aplicativo de delivery para restaurantes",
    description: "Aplicativo para pequenos restaurantes receberem pedidos online na sua cidade.",
    objective: "Permitir que restaurantes locais recebam pedidos sem intermediários.",
    category: "Mobile",
    skills: [],
    functional_requirements: ["Cadastro de restaurantes", "Carrinho e pedidos"],
    non_functional_requirements: ["Funcionar bem em celulares simples"],
    deliverables: ["Aplicativo publicado", "Painel do restaurante"],
    suggested_deadline: "3 meses (sugestão)",
    suggested_budget: null,
    hiring_modality: "individual",
    conditions: [],
    missing_information: ["Orçamento disponível"],
    recommendations: ["Começar por uma versão mínima"],
    assumptions: ["Plataforma Android e iOS"],
    ...overrides,
  });
}

export const finalAnswer = (overrides: Record<string, unknown> = {}) => message([textBlock(resultJson(overrides))], "end_turn");

const REACT: CatalogSkill = { id: "sk-react", name: "React", category: "Front-end", related: ["TypeScript"] };
const FLUTTER: CatalogSkill = { id: "sk-flutter", name: "Flutter", category: "Mobile", related: ["Dart"] };

export function fakeCatalog(skills: CatalogSkill[] = [REACT, FLUTTER]) {
  const calls: { query?: string; category?: string }[] = [];
  const reader: SkillCatalogReader = {
    async search(filter) {
      calls.push(filter);
      return skills;
    },
  };
  return { reader, calls };
}

export function failingCatalog(error: Error) {
  const calls: unknown[] = [];
  const reader: SkillCatalogReader = {
    async search(filter) {
      calls.push(filter);
      throw error;
    },
  };
  return { reader, calls };
}

export const CHAT = (content = "Quero criar um aplicativo de delivery para pequenos restaurantes da minha cidade.") => [
  { role: "user" as const, content },
];
