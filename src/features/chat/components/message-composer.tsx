"use client";

import { SendHorizontal } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { idleState, type ActionState } from "@/features/identity/types";

type MessageComposerProps = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  maxLength: number;
  /** Ready-made first messages, for people who do not know what to write. Shown only in an empty conversation. */
  suggestions?: string[];
};

/** The box at the bottom of a conversation. Enter sends, Shift+Enter breaks the line. */
export function MessageComposer({ action, maxLength, suggestions = [] }: MessageComposerProps) {
  const [text, setText] = useState("");
  const [state, formAction, pending] = useActionState(async (previous: ActionState, formData: FormData) => {
    const result = await action(previous, formData);
    // Only a sent message clears the box; on an error the person keeps what they wrote.
    if (result.status === "success") setText("");
    return result;
  }, idleState);
  const formRef = useRef<HTMLFormElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const error = state.fieldErrors?.body?.[0];

  const fill = (value: string) => {
    setText(value);
    fieldRef.current?.focus();
  };

  return (
    <form ref={formRef} action={formAction} className="grid gap-3" noValidate>
      {suggestions.length > 0 ? (
        <div className="grid gap-2">
          <p className="text-sm text-muted-foreground">Sem saber o que escrever? Comece por uma destas:</p>
          <ul className="flex flex-wrap gap-2">
            {suggestions.map((suggestion) => (
              <li key={suggestion}>
                <button
                  type="button"
                  onClick={() => fill(suggestion)}
                  className="rounded-full border border-border px-3 py-1.5 text-left text-sm transition-colors hover:border-primary hover:bg-primary/10 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {suggestion}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="body" className="sr-only">
          Sua mensagem
        </Label>
        <div className="flex items-end gap-2">
          <Textarea
            ref={fieldRef}
            id="body"
            name="body"
            rows={2}
            required
            maxLength={maxLength}
            placeholder="Escreva sua mensagem…"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              if (text.trim()) formRef.current?.requestSubmit();
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={["body-hint", error ? "body-error" : null].filter(Boolean).join(" ")}
            className="max-h-40 min-h-12 flex-1"
          />
          <Button type="submit" disabled={pending || !text.trim()} aria-busy={pending} className="shrink-0">
            {pending ? "Enviando…" : "Enviar"}
            <SendHorizontal aria-hidden="true" data-icon="inline-end" />
          </Button>
        </div>
        {error ? (
          <p id="body-error" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <p id="body-hint" className="text-xs text-muted-foreground">
          Enter envia. Shift+Enter pula uma linha.
          {text.length > maxLength - 200 ? ` ${text.length} de ${maxLength} caracteres.` : ""}
        </p>
      </div>
    </form>
  );
}
