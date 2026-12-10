import type { ReactNode } from "react";
import { Breadcrumbs, type Crumb } from "./breadcrumbs";

type PageShellProps = {
  title: string;
  description?: string;
  children: ReactNode;
  /** Narrow column for forms; wide for content pages. */
  width?: "narrow" | "wide" | "full";
  /** Something to the left of the title, such as an avatar. */
  leading?: ReactNode;
  /** Trail for detail pages; the last item is the current page. */
  breadcrumbs?: readonly Crumb[];
};

/** Standard page body: one <main>, one <h1>, consistent spacing. */
export function PageShell({ title, description, children, width = "narrow", leading, breadcrumbs }: PageShellProps) {
  const max = width === "narrow" ? "max-w-md" : width === "wide" ? "max-w-3xl" : "max-w-5xl";
  return (
    <main id="conteudo" className="mx-auto w-full flex-1 px-4 py-12 sm:px-6 sm:py-16">
      <div className={`mx-auto grid ${max} gap-10`}>
        {breadcrumbs ? <Breadcrumbs items={breadcrumbs} /> : null}
        <header className="flex flex-wrap items-center gap-x-6 gap-y-4">
          {leading}
          <div className="grid min-w-0 flex-1 gap-3">
            <h1 className="text-4xl leading-[1.05] font-semibold sm:text-5xl">{title}</h1>
            {description ? <p className="max-w-prose text-lg text-muted-foreground">{description}</p> : null}
          </div>
        </header>
        {children}
      </div>
    </main>
  );
}
