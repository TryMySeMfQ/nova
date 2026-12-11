"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { idleState } from "@/features/identity/types";
import { reviewImageAction } from "../actions";

/** Approve, or reject with a reason that the owner will read. */
export function ImageReviewForm({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState(reviewImageAction.bind(null, id), idleState);
  if (state.status === "success") return <FormMessage state={state} />;

  return (
    <form action={formAction} className="grid gap-3" noValidate>
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor={`reason-${id}`}>Motivo (obrigatório para rejeitar)</Label>
        <Textarea id={`reason-${id}`} name="reason" rows={2} maxLength={300} />
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" name="decision" value="approve" disabled={pending} aria-busy={pending}>
          Aprovar
        </Button>
        <Button type="submit" name="decision" value="reject" variant="outline" disabled={pending} aria-busy={pending}>
          Rejeitar com motivo
        </Button>
      </div>
    </form>
  );
}
