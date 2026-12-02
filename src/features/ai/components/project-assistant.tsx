"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatRange, parseBrlToCents } from "@/features/projects/money";
import { saveDraftSchema, type AssistantResult, type SaveDraft } from "../schemas";

type Turn = { role: "user" | "assistant"; content: string };

type FormState = {
  title: string;
  description: string;
  objective: string;
  category: string;
  skills: string;
  functional: string;
  nonFunctional: string;
  deliverables: string;
  deadline: string;
  min: string;
  max: string;
  slots: string;
  modality: "individual" | "team";
  conditions: string;
};

const EMPTY: FormState = {
  title: "",
  description: "",
  objective: "",
  category: "",
  skills: "",
  functional: "",
  nonFunctional: "",
  deliverables: "",
  deadline: "",
  min: "",
  max: "",
  slots: "1",
  modality: "individual",
  conditions: "",
};

const lines = (items: string[]) => items.join("\n");
const toList = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);
const toBrl = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

function fromResult(result: AssistantResult): Partial<FormState> {
  return {
    ...(result.title !== null && { title: result.title }),
    ...(result.description !== null && { description: result.description }),
    ...(result.objective !== null && { objective: result.objective }),
    ...(result.category !== null && { category: result.category }),
    skills: lines(result.skills.map((skill) => skill.name)),
    functional: lines(result.functional_requirements),
    nonFunctional: lines(result.non_functional_requirements),
    deliverables: lines(result.deliverables),
    ...(result.suggested_deadline !== null && { deadline: result.suggested_deadline }),
    ...(result.suggested_budget && { min: toBrl(result.suggested_budget.min_cents), max: toBrl(result.suggested_budget.max_cents) }),
    ...(result.hiring_modality && { modality: result.hiring_modality }),
    conditions: lines(result.conditions),
  };
}

function buildDraft(form: FormState): { draft: SaveDraft } | { error: string } {
  const min = parseBrlToCents(form.min);
  const max = parseBrlToCents(form.max);
  if (min === null || max === null) return { error: "Informe o valor mínimo e o máximo do projeto. A IA não decide o orçamento por você." };
  const parsed = saveDraftSchema.safeParse({
    title: form.title,
    description: form.description,
    objective: form.objective.trim() || null,
    category: form.category.trim() || null,
    skills: toList(form.skills),
    functional_requirements: toList(form.functional),
    non_functional_requirements: toList(form.nonFunctional),
    deliverables: toList(form.deliverables),
    suggested_deadline: form.deadline.trim() || null,
    budget_min_cents: min,
    budget_max_cents: max,
    slots: Number(form.slots),
    hiring_modality: form.modality,
    conditions: toList(form.conditions),
  });
  if (!parsed.success) {
    return {
      error:
        "Revise os campos: título de 5 a 120 caracteres, descrição de 20 a 2000, valor máximo maior ou igual ao mínimo, de 1 a 10 vagas e listas curtas.",
    };
  }
  return { draft: parsed.data };
}

async function post<T>(url: string, body: unknown): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) return { ok: false, error: data.error ?? "Algo deu errado. Tente de novo." };
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, error: "Não foi possível falar com o servidor. Verifique sua conexão e tente de novo." };
  }
}

type Confirmation = {
  token: string;
  draft: SaveDraft;
  summary: { action: string; title: string; modality: string; slots: number; budget_min_cents: number; budget_max_cents: number; description: string };
};

function AiBadge({ show }: { show: boolean }) {
  return show ? (
    <Badge variant="secondary" className="ml-2">
      Sugestão da IA
    </Badge>
  ) : null;
}

export function ProjectAssistant() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<"chat" | "confirm" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AssistantResult | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  // Fields the client typed or edited: the AI never overwrites these, and they lose the AI badge.
  const [edited, setEdited] = useState<ReadonlySet<keyof FormState>>(new Set());
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  function fail(message: string) {
    setError(message);
    requestAnimationFrame(() => errorRef.current?.focus());
  }

  function change<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setEdited((current) => new Set(current).add(key));
    setConfirmation(null);
  }

  async function send() {
    const content = input.trim();
    if (!content || busy) return;
    const next: Turn[] = [...turns, { role: "user", content }];
    setTurns(next);
    setInput("");
    setError(null);
    setBusy("chat");
    const response = await post<{ result: AssistantResult }>("/api/ai/project-assistant", { messages: next });
    setBusy(null);
    if (!response.ok) {
      fail(response.error);
      return;
    }
    const { result: next_result } = response.data;
    setResult(next_result);
    setTurns([
      ...next,
      {
        role: "assistant",
        content: [next_result.message, ...next_result.questions.map((q) => `• ${q}`)].join("\n"),
      },
    ]);
    const suggested = fromResult(next_result);
    setForm((current) => {
      const merged = { ...current };
      for (const [key, value] of Object.entries(suggested) as [keyof FormState, string][]) {
        if (!edited.has(key)) (merged as Record<string, string>)[key] = value;
      }
      return merged;
    });
    setConfirmation(null);
  }

  async function review() {
    setError(null);
    const built = buildDraft(form);
    if ("error" in built) {
      fail(built.error);
      return;
    }
    setBusy("confirm");
    const response = await post<{ token: string; summary: Confirmation["summary"] }>("/api/ai/project-assistant/confirmation", { draft: built.draft });
    setBusy(null);
    if (!response.ok) {
      fail(response.error);
      return;
    }
    setConfirmation({ token: response.data.token, draft: built.draft, summary: response.data.summary });
  }

  async function save() {
    if (!confirmation) return;
    setError(null);
    setBusy("save");
    const response = await post<{ projectId: string }>("/api/ai/project-assistant/save", {
      draft: confirmation.draft,
      token: confirmation.token,
    });
    setBusy(null);
    if (!response.ok) {
      fail(response.error);
      setConfirmation(null);
      return;
    }
    setSavedId(response.data.projectId);
  }

  function discard() {
    setTurns([]);
    setInput("");
    setResult(null);
    setForm(EMPTY);
    setEdited(new Set());
    setConfirmation(null);
    setError(null);
  }

  const isAi = (key: keyof FormState, fieldHasValue: string) => !edited.has(key) && fieldHasValue.trim() !== "" && result !== null;
  const hasDraft = result !== null && (result.title !== null || result.description !== null);

  if (savedId) {
    return (
      <div className="grid gap-4">
        <Alert role="status">
          <AlertDescription>
            Rascunho salvo. <strong>Ele ainda não foi publicado.</strong> Revise os campos e envie para a revisão da moderação quando estiver pronto.
          </AlertDescription>
        </Alert>
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href={`/meus-projetos/${savedId}`}>Abrir o rascunho</Link>
          </Button>
          <Button variant="outline" onClick={() => { setSavedId(null); discard(); }}>
            Criar outro com o assistente
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-8">
      <section aria-labelledby="conversa" className="grid gap-4">
        <h2 id="conversa" className="text-xl font-semibold">
          Conversa
        </h2>
        <p className="text-sm text-muted-foreground">
          Descreva a sua ideia. O assistente faz perguntas e monta um rascunho. Ele só sugere: nada é salvo ou publicado sem a sua confirmação.
        </p>

        <ol aria-live="polite" className="grid gap-3">
          {turns.map((turn, index) => (
            <li
              key={index}
              className={`max-w-[90%] rounded-xl border border-border p-4 whitespace-pre-line ${
                turn.role === "user" ? "justify-self-end bg-card" : "justify-self-start"
              }`}
            >
              <span className="mb-1 block text-xs text-muted-foreground">{turn.role === "user" ? "Você" : "Assistente Nova"}</span>
              {turn.content}
            </li>
          ))}
          {busy === "chat" ? (
            <li role="status" className="justify-self-start rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
              O assistente está pensando…
            </li>
          ) : null}
        </ol>

        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <Label htmlFor="assistant-input">{turns.length === 0 ? "Sua ideia" : "Sua resposta"}</Label>
          <Textarea
            id="assistant-input"
            rows={4}
            maxLength={2000}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ex.: Quero criar um aplicativo de delivery para pequenos restaurantes da minha cidade."
            disabled={busy !== null}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={busy !== null || input.trim().length === 0} aria-busy={busy === "chat"}>
              {busy === "chat" ? "Enviando…" : turns.length === 0 ? "Começar" : "Enviar"}
            </Button>
            {turns.length > 0 ? (
              <Button type="button" variant="ghost" onClick={discard} disabled={busy !== null}>
                Descartar e recomeçar
              </Button>
            ) : null}
          </div>
        </form>

        {error ? (
          <Alert ref={errorRef} tabIndex={-1} role="alert" variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
      </section>

      {result && (result.missing_information.length > 0 || result.recommendations.length > 0 || result.assumptions.length > 0) ? (
        <section aria-labelledby="notas" className="grid gap-3 rounded-xl border border-border p-5">
          <h2 id="notas" className="text-lg font-semibold">
            Notas do assistente <Badge variant="secondary">IA</Badge>
          </h2>
          {[
            ["Ainda falta definir", result.missing_information],
            ["Recomendações", result.recommendations],
            ["O que o assistente presumiu", result.assumptions],
          ].map(([title, items]) =>
            (items as string[]).length > 0 ? (
              <div key={title as string}>
                <h3 className="text-sm font-medium">{title as string}</h3>
                <ul className="list-disc pl-5 text-sm text-muted-foreground">
                  {(items as string[]).map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null,
          )}
          {result.skills.length > 0 ? (
            <div>
              <h3 className="text-sm font-medium">Habilidades</h3>
              <ul className="mt-1 flex flex-wrap gap-2">
                {result.skills.map((skill) => (
                  <li key={skill.name}>
                    <Badge variant={skill.source === "catalog" ? "default" : "outline"}>
                      {skill.name} · {skill.source === "catalog" ? "do catálogo da Nova" : "recomendação da IA"}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      {hasDraft ? (
        <section aria-labelledby="rascunho" className="grid gap-5">
          <div className="grid gap-1">
            <h2 id="rascunho" className="text-xl font-semibold">
              Rascunho
            </h2>
            <p className="text-sm text-muted-foreground">
              Revise e edite à vontade. O que o assistente sugeriu aparece com o selo &quot;Sugestão da IA&quot;; ao editar, o campo passa a ser seu. Este rascunho{" "}
              <strong>ainda não foi salvo nem publicado</strong>.
            </p>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="d-title">
              Título<AiBadge show={isAi("title", form.title)} />
            </Label>
            <Input id="d-title" value={form.title} maxLength={120} onChange={(e) => change("title", e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="d-description">
              Descrição<AiBadge show={isAi("description", form.description)} />
            </Label>
            <Textarea id="d-description" rows={5} maxLength={2000} value={form.description} onChange={(e) => change("description", e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="d-objective">
              Objetivo<AiBadge show={isAi("objective", form.objective)} />
            </Label>
            <Input id="d-objective" value={form.objective} maxLength={500} onChange={(e) => change("objective", e.target.value)} />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="d-category">
                Categoria<AiBadge show={isAi("category", form.category)} />
              </Label>
              <Input id="d-category" value={form.category} maxLength={60} onChange={(e) => change("category", e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="d-deadline">
                Prazo desejado<AiBadge show={isAi("deadline", form.deadline)} />
              </Label>
              <Input id="d-deadline" value={form.deadline} maxLength={120} onChange={(e) => change("deadline", e.target.value)} />
            </div>
          </div>
          {([
            ["skills", "Habilidades (uma por linha)"],
            ["functional", "Requisitos funcionais (um por linha)"],
            ["nonFunctional", "Requisitos não funcionais (um por linha)"],
            ["deliverables", "Entregáveis (um por linha)"],
            ["conditions", "Condições e observações (uma por linha)"],
          ] as const).map(([key, label]) => (
            <div key={key} className="grid gap-2">
              <Label htmlFor={`d-${key}`}>
                {label}
                <AiBadge show={isAi(key, form[key])} />
              </Label>
              <Textarea id={`d-${key}`} rows={3} value={form[key]} onChange={(e) => change(key, e.target.value)} />
            </div>
          ))}
          <div className="grid gap-5 sm:grid-cols-4">
            <div className="grid gap-2">
              <Label htmlFor="d-min">
                Valor mínimo (R$)<AiBadge show={isAi("min", form.min)} />
              </Label>
              <Input id="d-min" inputMode="decimal" value={form.min} onChange={(e) => change("min", e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="d-max">
                Valor máximo (R$)<AiBadge show={isAi("max", form.max)} />
              </Label>
              <Input id="d-max" inputMode="decimal" value={form.max} onChange={(e) => change("max", e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="d-slots">Vagas (1 a 10)</Label>
              <Input id="d-slots" type="number" min={1} max={10} value={form.slots} onChange={(e) => change("slots", e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="d-modality">
                Modalidade<AiBadge show={isAi("modality", form.modality) && result?.hiring_modality !== null} />
              </Label>
              <select
                id="d-modality"
                value={form.modality}
                onChange={(e) => change("modality", e.target.value as FormState["modality"])}
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              >
                <option value="individual">Individual</option>
                <option value="team">Equipe</option>
              </select>
            </div>
          </div>
          {form.min === "" && form.max === "" ? (
            <p className="text-sm text-muted-foreground">Todo projeto é remunerado: defina o valor mínimo e o máximo antes de salvar.</p>
          ) : null}

          {confirmation ? (
            <div role="region" aria-label="Confirmação" className="grid gap-4 rounded-xl border-2 border-primary p-5">
              <h3 className="text-lg font-semibold">Confirme antes de salvar</h3>
              <p>{confirmation.summary.action}</p>
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground">Título</dt>
                  <dd className="font-medium">{confirmation.summary.title}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Remuneração</dt>
                  <dd className="font-medium">{formatRange(confirmation.summary.budget_min_cents, confirmation.summary.budget_max_cents)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Modalidade e vagas</dt>
                  <dd className="font-medium">
                    {confirmation.summary.modality === "team" ? "Equipe" : "Individual"} · {confirmation.summary.slots}{" "}
                    {confirmation.summary.slots === 1 ? "vaga" : "vagas"}
                  </dd>
                </div>
              </dl>
              <div>
                <h4 className="text-sm text-muted-foreground">Descrição que será salva</h4>
                <p className="mt-1 max-h-60 overflow-auto rounded-lg border border-border p-3 text-sm whitespace-pre-line">
                  {confirmation.summary.description}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button onClick={() => void save()} disabled={busy !== null} aria-busy={busy === "save"}>
                  {busy === "save" ? "Salvando…" : "Confirmo: salvar como rascunho"}
                </Button>
                <Button variant="outline" onClick={() => setConfirmation(null)} disabled={busy !== null}>
                  Voltar e editar
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => void review()} disabled={busy !== null} aria-busy={busy === "confirm"}>
                {busy === "confirm" ? "Preparando…" : "Revisar e salvar rascunho"}
              </Button>
              <Button variant="ghost" onClick={discard} disabled={busy !== null}>
                Descartar rascunho
              </Button>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
