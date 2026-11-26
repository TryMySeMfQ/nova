import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRange } from "../money";
import type { ProjectRow } from "../server/queries";

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" });

export function ProjectCard({ project }: { project: ProjectRow }) {
  const snippet =
    project.description.length > 180 ? `${project.description.slice(0, 180).trimEnd()}…` : project.description;

  return (
    <Card className="h-full transition-colors focus-within:ring-3 focus-within:ring-ring/50 hover:border-ring">
      <CardHeader>
        <CardTitle className="text-lg">
          <Link href={`/projetos/${project.id}`} className="outline-none after:absolute after:inset-0">
            {project.title}
          </Link>
        </CardTitle>
        <CardDescription>
          {project.published_at ? `Publicado em ${dateFormat.format(new Date(project.published_at))}` : null}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <p className="text-sm text-muted-foreground">{snippet}</p>
        <dl className="grid gap-1 text-sm">
          <div className="flex gap-2">
            <dt className="text-muted-foreground">Remuneração:</dt>
            <dd className="font-medium">{formatRange(project.remuneration_min_cents, project.remuneration_max_cents)}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted-foreground">Vagas:</dt>
            <dd>{project.slots}</dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}
