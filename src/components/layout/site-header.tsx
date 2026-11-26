import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { AuthNav } from "./auth-nav";

export function SiteHeader() {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="rounded-md text-xl font-semibold tracking-tight text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          aria-label="Nova, página inicial"
        >
          Nova
        </Link>
        <nav aria-label="Principal" className="flex items-center gap-2">
          <Suspense
            fallback={
              <Button variant="ghost" size="sm" disabled aria-busy="true">
                Carregando…
              </Button>
            }
          >
            <AuthNav />
          </Suspense>
        </nav>
      </div>
    </header>
  );
}
