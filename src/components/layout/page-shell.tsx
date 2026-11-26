import type { ReactNode } from "react";

type PageShellProps = {
  title: string;
  description?: string;
  children: ReactNode;
  /** Narrow column for forms; wide for content pages. */
  width?: "narrow" | "wide" | "full";
};

/** Standard page body: one <main>, one <h1>, consistent spacing. */
export function PageShell({ title, description, children, width = "narrow" }: PageShellProps) {
  const max = width === "narrow" ? "max-w-md" : width === "wide" ? "max-w-3xl" : "max-w-5xl";
  return (
    <main id="conteudo" className="mx-auto w-full flex-1 px-4 py-10 sm:px-6 sm:py-14">
      <div className={`mx-auto grid ${max} gap-8`}>
        <header className="grid gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          {description ? <p className="text-muted-foreground">{description}</p> : null}
        </header>
        {children}
      </div>
    </main>
  );
}
