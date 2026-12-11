import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { MAX_FILTER_TAGS } from "../filter";
import type { Skill } from "../server/queries";

type DeveloperFilterProps = {
  /** The whole catalog, ordered by category and name. */
  catalog: Skill[];
  /** Slugs currently selected. */
  selected: string[];
  /** Where the form goes. The directory by default; the team page passes its own URL. */
  action?: string;
  /** Where "Limpar filtros" goes. Defaults to `action`. */
  clearHref?: string;
  ariaLabel?: string;
  /** More filters, rendered before the buttons (profile filters of the marketplace). */
  extra?: ReactNode;
  /** True when something besides tags is filtered, so "Limpar filtros" shows. */
  filtered?: boolean;
  /** Folds the whole tag list into one section, so long pages show results first. */
  collapsible?: boolean;
  /** Who the tags select, for the hint ("as pessoas" or "as equipes"). */
  subject?: string;
};

/**
 * A plain GET form: the chosen tags go to the URL (`?tag=react&tag=nodejs`), so a search can be
 * shared and the back button works. Categories are native <details>, open when they hold a
 * selected tag. Submitting always starts again at page 1.
 */
export function DeveloperFilter({
  catalog,
  selected,
  action = "/desenvolvedores",
  clearHref = action,
  ariaLabel = "Filtrar desenvolvedores por habilidade",
  extra,
  filtered = false,
  collapsible = false,
  subject = "as pessoas",
}: DeveloperFilterProps) {
  const chosen = new Set(selected);
  const categories = new Map<string, Skill[]>();
  for (const skill of catalog) categories.set(skill.category, [...(categories.get(skill.category) ?? []), skill]);

  return (
    <form
      method="get"
      action={action}
      role="search"
      aria-label={ariaLabel}
      className="grid gap-4 rounded-xl border border-border p-4"
    >
      <p id="filter-hint" className="text-sm text-muted-foreground">
        Escolha até {MAX_FILTER_TAGS} habilidades. Aparecem só {subject} que têm todas as escolhidas.
      </p>

      <TagSection collapsible={collapsible} count={selected.length}>
      <div className="grid gap-2">
        {[...categories.entries()].map(([category, skills]) => {
          const count = skills.filter((skill) => chosen.has(skill.slug)).length;
          return (
            <details key={category} open={count > 0} className="rounded-lg border border-border px-3 py-2">
              <summary className="cursor-pointer text-sm font-medium">
                {category}
                {count > 0 ? <span className="text-muted-foreground"> · {count} selecionada{count > 1 ? "s" : ""}</span> : null}
              </summary>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {skills.map((skill) => (
                  <li key={skill.id}>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="tag"
                        value={skill.slug}
                        defaultChecked={chosen.has(skill.slug)}
                        aria-describedby="filter-hint"
                        className="size-4 accent-primary"
                      />
                      {skill.name}
                    </label>
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
      </div>
      </TagSection>

      {extra}

      <div className="flex flex-wrap gap-2">
        <Button type="submit">Filtrar</Button>
        {selected.length > 0 || filtered ? (
          <Button asChild variant="outline">
            <Link href={clearHref}>Limpar filtros</Link>
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function TagSection({ collapsible, count, children }: { collapsible: boolean; count: number; children: ReactNode }) {
  if (!collapsible) return <>{children}</>;
  return (
    <details open={count > 0} className="rounded-lg border border-border px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium">
        Filtrar por tecnologia
        {count > 0 ? <span className="text-muted-foreground"> · {count} selecionada{count > 1 ? "s" : ""}</span> : null}
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}
