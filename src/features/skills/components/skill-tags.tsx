import { Badge } from "@/components/ui/badge";
import type { Skill } from "../server/queries";

/** The tags of a public developer profile. Shows nothing when there are none. */
export function SkillTags({ skills }: { skills: Skill[] }) {
  if (skills.length === 0) return null;

  return (
    <section aria-labelledby="habilidades-perfil" className="grid gap-3">
      <h2 id="habilidades-perfil" className="text-lg font-medium">
        Habilidades
      </h2>
      <ul className="flex flex-wrap gap-2">
        {skills.map((skill) => (
          <li key={skill.id}>
            <Badge variant="secondary" className="h-6 px-3 text-sm">
              {skill.name}
            </Badge>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">Habilidades informadas pela própria pessoa.</p>
    </section>
  );
}
