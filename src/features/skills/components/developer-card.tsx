import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AVAILABILITY_LABELS, EXPERIENCE_LABELS, WORK_MODE_LABELS } from "@/features/identity/constants";
import type { DeveloperRow } from "../server/search";

const sinceFormat = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });

/**
 * One developer in the directory. Shows only what the public profile already shows.
 * `footer` (for example an invite button) sits above the card's stretched link, so it stays clickable.
 */
export function DeveloperCard({ developer, footer }: { developer: DeveloperRow; footer?: ReactNode }) {
  const bio = developer.bio ?? "";
  const snippet = bio.length > 160 ? `${bio.slice(0, 160).trimEnd()}…` : bio;

  const facts = [
    developer.availability ? AVAILABILITY_LABELS[developer.availability] : null,
    developer.experience_level ? EXPERIENCE_LABELS[developer.experience_level] : null,
    developer.work_mode ? WORK_MODE_LABELS[developer.work_mode] : null,
    developer.location,
  ].filter(Boolean);

  return (
    <Card className="h-full transition-colors focus-within:ring-3 focus-within:ring-ring/50 hover:border-ring">
      <CardHeader>
        <CardTitle className="text-lg">
          <Link href={`/desenvolvedores/${developer.id}`} className="outline-none after:absolute after:inset-0">
            {developer.display_name}
          </Link>
        </CardTitle>
        <CardDescription>Na Nova desde {sinceFormat.format(new Date(developer.created_at))}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {developer.headline ? <p className="font-medium">{developer.headline}</p> : null}
        {facts.length > 0 ? <p className="text-sm text-muted-foreground">{facts.join(" · ")}</p> : null}
        {snippet ? (
          <p className="text-sm text-muted-foreground">{snippet}</p>
        ) : (
          <p className="text-sm text-muted-foreground">Este perfil ainda não tem uma bio.</p>
        )}
        {developer.skills.length > 0 ? (
          <ul aria-label="Habilidades" className="flex flex-wrap gap-1.5">
            {developer.skills.map((skill) => (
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
