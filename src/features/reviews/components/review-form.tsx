"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { idleState, type ActionState } from "@/features/identity/types";

type ReviewFormProps = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  /** Prefix for the field ids, so one page can show several forms. */
  id: string;
  who: string;
};

export function ReviewForm({ action, id, who }: ReviewFormProps) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const ratingError = state.fieldErrors?.rating?.[0];
  const commentError = state.fieldErrors?.comment?.[0];

  return (
    <form action={formAction} className="grid gap-4 rounded-xl border border-border p-5" noValidate>
      <FormMessage state={state} />
      <fieldset className="grid gap-2" aria-describedby={ratingError ? `${id}-rating-error` : undefined}>
        <legend className="text-sm font-medium">Sua nota para {who}</legend>
        <div className="flex flex-wrap gap-4">
          {[1, 2, 3, 4, 5].map((value) => (
            <label key={value} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="rating"
                value={value}
                required
                defaultChecked={state.values?.rating === String(value)}
                className="size-4 accent-primary"
              />
              {value} {value === 1 ? "estrela" : "estrelas"}
            </label>
          ))}
        </div>
        {ratingError ? (
          <p id={`${id}-rating-error`} className="text-sm text-destructive">
            {ratingError}
          </p>
        ) : null}
      </fieldset>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-comment`}>Comentário (opcional)</Label>
        <Textarea
          id={`${id}-comment`}
          name="comment"
          rows={3}
          maxLength={1000}
          defaultValue={state.values?.comment}
          aria-invalid={commentError ? true : undefined}
          aria-describedby={commentError ? `${id}-comment-error` : undefined}
        />
        {commentError ? (
          <p id={`${id}-comment-error`} className="text-sm text-destructive">
            {commentError}
          </p>
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground">
        A avaliação não pode ser editada. Ela só fica visível para a outra pessoa quando ela também avaliar ou quando o
        prazo de 14 dias terminar.
      </p>
      <Button type="submit" size="sm" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? "Enviando…" : "Enviar avaliação"}
      </Button>
    </form>
  );
}
