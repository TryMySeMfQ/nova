import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { FactList } from "@/components/layout/fact-list";
import { AVAILABILITY_LABELS, WORK_MODE_LABELS } from "@/features/identity/constants";
import type { MarketplaceTeam } from "../server/queries";

/** One public team in the directory, as a row. Shows only what the public team page already shows. */
export function TeamCard({ team, footer }: { team: MarketplaceTeam; footer?: ReactNode }) {
  const snippet = team.description.length > 160 ? `${team.description.slice(0, 160).trimEnd()}…` : team.description;
  const facts = [
    team.availability ? AVAILABILITY_LABELS[team.availability] : null,
    team.work_mode ? WORK_MODE_LABELS[team.work_mode] : null,
    team.location,
  ].filter((fact): fact is string => Boolean(fact));

  return (
    <article className="group/row relative grid gap-4 py-6 transition-colors focus-within:bg-muted/40 hover:bg-muted/40 md:grid-cols-[1fr_15rem] md:gap-8">
      <div className="grid content-start gap-2">
        <div className="grid gap-0.5">
          <h3 className="text-xl leading-snug font-semibold">
            <Link href={`/equipes/${team.id}`} className="outline-none after:absolute after:inset-0 focus-visible:underline group-hover/row:underline">
              {team.name}
            </Link>
          </h3>
          <p className="text-sm text-muted-foreground">
            {team.member_count} {team.member_count === 1 ? "integrante" : "integrantes"}
          </p>
        </div>
        <FactList items={facts} label="Perfil" />
        <p className="max-w-prose text-muted-foreground">{snippet}</p>
        {team.skills.length > 0 ? (
          <ul aria-label="Tecnologias" className="flex flex-wrap gap-1.5">
            {team.skills.map((skill) => (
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
