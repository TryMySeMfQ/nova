import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { FactList } from "@/components/layout/fact-list";
import { AVAILABILITY_LABELS, EXPERIENCE_LABELS, WORK_MODE_LABELS } from "@/features/identity/constants";
import type { DeveloperRow } from "../server/search";

const sinceFormat = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });

/**
 * One developer in the directory, as a row. Shows only what the public profile already shows.
 * `footer` (for example the favorite and invite buttons) sits in the right column, above the row's stretched
 * link, so it stays clickable.
 */
export function DeveloperCard({ developer, footer }: { developer: DeveloperRow; footer?: ReactNode }) {
  const bio = developer.bio ?? "";
  const snippet = bio.length > 160 ? `${bio.slice(0, 160).trimEnd()}…` : bio;

  const facts = [
    developer.availability ? AVAILABILITY_LABELS[developer.availability] : null,
    developer.experience_level ? EXPERIENCE_LABELS[developer.experience_level] : null,
    developer.work_mode ? WORK_MODE_LABELS[developer.work_mode] : null,
    developer.location,
  ].filter((fact): fact is string => Boolean(fact));

  return (
    <article className="group/row relative grid gap-4 py-6 transition-colors focus-within:bg-muted/40 hover:bg-muted/40 md:grid-cols-[1fr_15rem] md:gap-8">
      <div className="grid content-start gap-2">
        <div className="grid gap-0.5">
          <h3 className="text-xl leading-snug font-semibold">
            <Link href={`/desenvolvedores/${developer.id}`} className="outline-none after:absolute after:inset-0 focus-visible:underline group-hover/row:underline">
              {developer.display_name}
            </Link>
          </h3>
          <p className="text-sm text-muted-foreground">Na Nova desde {sinceFormat.format(new Date(developer.created_at))}</p>
        </div>
        {developer.headline ? <p className="font-medium">{developer.headline}</p> : null}
        <FactList items={facts} label="Perfil" />
        <p className="max-w-prose text-muted-foreground">{snippet || "Este perfil ainda não tem uma bio."}</p>
        {developer.skills.length > 0 ? (
          <ul aria-label="Habilidades" className="flex flex-wrap gap-1.5">
            {developer.skills.map((skill) => (
              <li key={skill.slug}>
                <Badge variant="secondary">{skill.name}</Badge>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {footer ? <div className="relative z-10 md:self-start">{footer}</div> : null}
    </article>
  );
}
