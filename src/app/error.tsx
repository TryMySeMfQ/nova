"use client";

import { useEffect } from "react";
import { PageShell } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log only the digest: the message may contain internal details.
    console.error("[app-error]", error.digest ?? "no-digest");
  }, [error]);

  return (
    <PageShell
      title="Algo deu errado"
      description="Não foi possível carregar esta página. Você pode tentar de novo."
    >
      <Button onClick={reset} className="justify-self-start">
        Tentar novamente
      </Button>
    </PageShell>
  );
}
