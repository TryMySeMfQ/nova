"use client";

import { useEffect, useRef } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { ActionState } from "@/features/identity/types";

/**
 * Result of a form submission. Errors use role="alert" and take focus so
 * keyboard and screen-reader users notice them; success uses role="status".
 */
export function FormMessage({ state }: { state: ActionState }) {
  const ref = useRef<HTMLDivElement>(null);
  const isError = state.status === "error";

  useEffect(() => {
    if (isError) ref.current?.focus();
  }, [isError, state]);

  if (state.status === "idle" || !state.message) return null;

  return (
    <Alert
      ref={ref}
      tabIndex={-1}
      role={isError ? "alert" : "status"}
      variant={isError ? "destructive" : "default"}
      className="focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <AlertDescription>{state.message}</AlertDescription>
    </Alert>
  );
}
