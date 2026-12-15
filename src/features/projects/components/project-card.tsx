import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { EXPERIENCE_LABELS } from "@/features/identity/constants";
import type { Skill } from "@/features/skills/server/queries";
import { formatRange } from "../money";
import type { ProjectRow } from "../server/queries";

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
const deadlineFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" });

/**
 * One project in a list, as a row: what it is on the left, what matters for the decision (pay and slots)
 * lined up on the right, so a long list can be scanned down the column. The whole row is the link.
 * `footer` (the favorite button, D-108) sits above the row's stretched link, so it stays clickable.
 */
export function ProjectCard({ project, skills, footer }: { project: ProjectRow; skills?: Skill[]; footer?: ReactNode }) {
  const snippet =
    project.description.length > 180 ? `${project.description.slice(0, 180).trimEnd()}…` : project.description;

  return (
    <article className="group/project relative grid gap-4 py-6 transition-colors hover:bg-muted/40 focus-within:bg-muted/40 md:grid-cols-[1fr_17rem_4.5rem] md:items-start md:gap-8">
      <div className="grid gap-1.5">
        <h3 className="text-xl leading-snug font-semibold">
          <Link href={`/projetos/${project.id}`} className="outline-none after:absolute after:inset-0 focus-visible:underline group-hover/project:underline">
            {project.title}
          </Link>
        </h3>
        {project.published_at ? (
          <p className="text-sm text-muted-foreground">Publicado em {dateFormat.format(new Date(project.published_at))}</p>
        ) : null}
        <p className="mt-1 max-w-prose text-muted-foreground">{snippet}</p>
        {project.difficulty || project.deadline ? (
          <p className="text-sm text-muted-foreground">
            {project.difficulty ? `Nível: ${EXPERIENCE_LABELS[project.difficulty]}` : null}
            {project.difficulty && project.deadline ? " · " : null}
            {project.deadline ? `Prazo: ${deadlineFormat.format(new Date(`${project.deadline}T00:00:00`))}` : null}
          </p>
        ) : null}
        {skills && skills.length > 0 ? (
          <ul aria-label="Tecnologias" className="flex flex-wrap gap-1.5">
            {skills.map((skill) => (
              <li key={skill.slug}>
                <Badge variant="secondary">{skill.name}</Badge>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <dl className="contents">
        <div className="grid gap-0.5 md:text-right">
          <dt className="text-sm text-muted-foreground">Remuneração</dt>
          <dd className="figures text-lg font-semibold whitespace-nowrap">{formatRange(project.remuneration_min_cents, project.remuneration_max_cents)}</dd>
        </div>
        <div className="grid gap-0.5 md:text-right">
          <dt className="text-sm text-muted-foreground">{project.slots === 1 ? "Vaga" : "Vagas"}</dt>
          <dd className="figures text-lg font-semibold">{project.slots}</dd>
        </div>
      </dl>
      {footer ? <div className="relative z-10 md:col-span-3 md:justify-self-start">{footer}</div> : null}
    </article>
  );
}
