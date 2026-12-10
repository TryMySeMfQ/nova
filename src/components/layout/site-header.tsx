import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { AuthNav } from "./auth-nav";
import { NovaMark } from "./nova-mark";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/65">
      <div className="mx-auto flex min-h-16 w-full max-w-6xl items-center justify-between gap-x-6 gap-y-2 px-4 py-2 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-md font-heading text-2xl font-semibold tracking-tight text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          aria-label="Nova, página inicial"
        >
          <NovaMark className="size-7" />
          Nova
        </Link>
        <nav aria-label="Principal" className="flex flex-wrap items-center justify-end gap-1">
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
