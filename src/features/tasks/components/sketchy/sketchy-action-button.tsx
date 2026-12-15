"use client";

import { useActionState } from "react";
import { idleState, type ActionState } from "@/features/identity/types";
import { RoughBox } from "./rough-box";

export function SketchyActionButton({
  action,
  label,
  pendingLabel,
  seed,
  fill = "#FFFFFF",
  confirmMessage,
}: {
  action: () => Promise<ActionState>;
  label: string;
  pendingLabel: string;
  seed: number;
  fill?: string;
  confirmMessage?: string;
}) {
  const [, formAction, pending] = useActionState(async () => action(), idleState);

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (confirmMessage && !window.confirm(confirmMessage)) event.preventDefault();
      }}
    >
      <button type="submit" disabled={pending} aria-busy={pending}>
        <RoughBox seed={seed} fill={fill} roughness={1.5} strokeWidth={1.3}>
          <span className="block px-3 py-1 text-sm">{pending ? pendingLabel : label}</span>
        </RoughBox>
      </button>
    </form>
  );
}
