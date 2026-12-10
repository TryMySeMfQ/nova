import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AVAILABILITY_LABELS, WORK_MODE_LABELS } from "@/features/identity/constants";
import type { MarketplaceTeam } from "../server/queries";

/** One public team in the directory. Shows only what the public team page already shows. */
export function TeamCard({ team, footer }: { team: MarketplaceTeam; footer?: ReactNode }) {
  const snippet = team.description.length > 160 ? `${team.description.slice(0, 160).trimEnd()}…` : team.description;
  const facts = [
    team.availability ? AVAILABILITY_LABELS[team.availability] : null,
    team.work_mode ? WORK_MODE_LABELS[team.work_mode] : null,
    team.location,
  ].filter(Boolean);

  return (
    <Card className="h-full transition-colors focus-within:ring-3 focus-within:ring-ring/50 hover:border-ring">
      <CardHeader>
        <CardTitle className="text-lg">
          <Link href={`/equipes/${team.id}`} className="outline-none after:absolute after:inset-0">
            {team.name}
          </Link>
        </CardTitle>
        <CardDescription>
          {team.member_count} {team.member_count === 1 ? "integrante" : "integrantes"}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <p className="text-sm text-muted-foreground">{snippet}</p>
        {facts.length > 0 ? <p className="text-sm text-muted-foreground">{facts.join(" · ")}</p> : null}
        {team.skills.length > 0 ? (
          <ul aria-label="Tecnologias" className="flex flex-wrap gap-1.5">
            {team.skills.map((skill) => (
              <li key={skill.slug}>
                <Badge variant="secondary">{skill.name}</Badge>
              </li>
            ))}
          </ul>
        ) : null}
        {footer ? <div className="relative z-10">{footer}</div> : null}
      </CardContent>
    </Card>
  );
}
