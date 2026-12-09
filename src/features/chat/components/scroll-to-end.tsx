"use client";

import { useEffect, useRef } from "react";

/** Puts the newest message in view when a conversation opens or a message arrives. */
export function ScrollToEnd({ trigger }: { trigger: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (trigger > 0) ref.current?.scrollIntoView({ block: "end" });
  }, [trigger]);
  return <div ref={ref} aria-hidden="true" />;
}
