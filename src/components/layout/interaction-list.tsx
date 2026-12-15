import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Shared list wrapper for one-row-per-item screens (propostas, convites, contratações):
 * rows with dividers, never `panel` — the design system reserves `panel` for a standalone
 * object (a profile, a form), not list items (DESIGN-SYSTEM.md, "Listas usam linhas, não painéis").
 */
export function InteractionList({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-border border-y border-border">{children}</ul>;
}

export function InteractionRow({
  title,
  titleHref,
  badge,
  meta,
  body,
  note,
  actions,
}: {
  /** Row title. Plain text when there is nothing to link to (e.g. a project that no longer exists). */
  title: ReactNode;
  titleHref?: string;
  /** Status badge, shown top-right of the title. */
  badge: ReactNode;
  /** Secondary line (dates, counterpart, remuneration…). */
  meta: ReactNode;
  /** Optional free-text content (a message), below the meta line. */
  body?: ReactNode;
  /** Optional extra note that isn't an action (e.g. a confirmation status). */
  note?: ReactNode;
  /** Buttons/forms for this row; wrapped in a single wrapping row. */
  actions?: ReactNode;
}) {
  return (
    <li className="grid gap-3 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          {titleHref ? (
            <Link href={titleHref} className="underline-offset-4 hover:underline">
              {title}
            </Link>
          ) : (
            title
          )}
        </h2>
        {badge}
      </div>
      <p className="text-sm text-muted-foreground">{meta}</p>
      {body ? <div className="whitespace-pre-line">{body}</div> : null}
      {note}
      {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
    </li>
  );
}
