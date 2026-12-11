"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Button } from "@/components/ui/button";
import { idleState, type ActionState } from "@/features/identity/types";

type ConfirmActionFormProps = {
  /** A Server Action already bound to its target id. */
  action: () => Promise<ActionState>;
  label: string;
  pendingLabel: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  /** When set, the browser asks for confirmation before running the action. */
  confirmMessage?: string;
  /** A longer accessible name, when several buttons share the same label on a page. */
  ariaLabel?: string;
};

/** A single-button form for an action on one item, with its result message. */
export function ConfirmActionForm({
  action,
  label,
  pendingLabel,
  variant = "outline",
  confirmMessage,
  ariaLabel,
}: ConfirmActionFormProps) {
  const [state, formAction, pending] = useActionState(async () => action(), idleState);

  return (
    <form
      action={formAction}
      className="grid gap-2"
      onSubmit={(event) => {
        if (confirmMessage && !window.confirm(confirmMessage)) event.preventDefault();
      }}
    >
      <Button type="submit" size="sm" variant={variant} disabled={pending} aria-busy={pending} aria-label={ariaLabel}>
        {pending ? pendingLabel : label}
      </Button>
      <FormMessage state={state} />
    </form>
  );
}
