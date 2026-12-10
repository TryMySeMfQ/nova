import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRange } from "../money";
import type { ProjectRow } from "../server/queries";

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" });

export function ProjectCard({ project }: { project: ProjectRow }) {
  const snippet =
    project.description.length > 180 ? `${project.description.slice(0, 180).trimEnd()}…` : project.description;

  return (
    <Card className="group/project relative h-full transition-all hover:-translate-y-0.5 hover:ring-primary/60 focus-within:ring-3 focus-within:ring-ring/50">
      <CardHeader>
        <CardTitle className="font-heading text-xl leading-snug">
          <Link href={`/projetos/${project.id}`} className="outline-none after:absolute after:inset-0">
            {project.title}
          </Link>
        </CardTitle>
        <CardDescription>
          {project.published_at ? `Publicado em ${dateFormat.format(new Date(project.published_at))}` : null}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid flex-1 content-between gap-5">
        <p className="text-muted-foreground">{snippet}</p>
        <dl className="flex items-end justify-between gap-4 border-t border-border pt-4">
          <div className="grid gap-0.5">
            <dt className="text-xs text-muted-foreground">Remuneração</dt>
            <dd className="font-heading text-lg font-semibold text-foreground">
              {formatRange(project.remuneration_min_cents, project.remuneration_max_cents)}
            </dd>
          </div>
          <div className="grid gap-0.5 text-right">
            <dt className="text-xs text-muted-foreground">{project.slots === 1 ? "Vaga" : "Vagas"}</dt>
            <dd className="font-medium">{project.slots}</dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}
