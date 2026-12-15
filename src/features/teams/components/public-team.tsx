import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/layout/avatar";
import { AVAILABILITY_LABELS, WORK_MODE_LABELS } from "@/features/identity/constants";
import type { Skill } from "@/features/skills/server/queries";
import type { PublicTeam, PublicTeamMember, TeamRating } from "../server/queries";
import { TeamReputation } from "./team-reputation";

type Props = { team: PublicTeam; skills: Skill[]; members: PublicTeamMember[]; rating: TeamRating; logoUrl?: string | null };

/** What a team published. Everything is declared by the leadership; Nova does not verify it. */
export function PublicTeamProfile({ team, skills, members, rating, logoUrl }: Props) {
  const facts = [
    ["Disponibilidade", team.availability ? AVAILABILITY_LABELS[team.availability] : null],
    ["Modalidade de atendimento", team.work_mode ? WORK_MODE_LABELS[team.work_mode] : null],
    ["Localização", team.location],
    ["Especialidades", team.specialties?.join(", ") ?? null],
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));

  return (
    <div className="grid gap-8">
      <header className="flex flex-wrap items-center gap-5">
        <Avatar name={team.name} imageUrl={logoUrl} className="size-20 text-3xl" />
        <div className="grid gap-1">
          <h2 className="text-3xl font-semibold">{team.name}</h2>
          <p className="text-muted-foreground">Equipe na Nova</p>
        </div>
      </header>

      <dl className="grid grid-cols-2 divide-x divide-border panel text-center">
        <div className="grid gap-1 p-4">
          <dd className="font-heading text-3xl font-semibold">{team.member_count}</dd>
          <dt className="text-sm text-muted-foreground">{team.member_count === 1 ? "integrante" : "integrantes"}</dt>
        </div>
        <div className="grid gap-1 p-4">
          <dd className="font-heading text-3xl font-semibold">{team.completed_projects}</dd>
          <dt className="text-sm text-muted-foreground">{team.completed_projects === 1 ? "projeto concluído na Nova" : "projetos concluídos na Nova"}</dt>
        </div>
      </dl>

      <TeamReputation rating={rating} />

      <section aria-labelledby="sobre" className="grid gap-2">
        <h3 id="sobre" className="text-lg font-medium">
          Sobre
        </h3>
        <p className="whitespace-pre-line">{team.description}</p>
      </section>

      {facts.length > 0 ? (
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {facts.map(([label, value]) => (
            <div key={label} className="grid gap-0.5">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {skills.length > 0 ? (
        <section aria-labelledby="tecnologias" className="grid gap-2">
          <h3 id="tecnologias" className="text-lg font-medium">
            Tecnologias
          </h3>
          <ul className="flex flex-wrap gap-2">
            {skills.map((skill) => (
              <li key={skill.id} className="rounded-full border border-border px-3 py-1 text-sm">
                {skill.name}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">Informadas pela equipe; a Nova não as verifica.</p>
        </section>
      ) : null}

      <section aria-labelledby="integrantes-publicos" className="grid gap-2">
        <h3 id="integrantes-publicos" className="text-lg font-medium">
          Integrantes
        </h3>
        {members.length === 0 ? (
          <p className="text-muted-foreground">Nenhum integrante escolheu aparecer publicamente.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {members.map((member) => (
              <li key={member.profile_id} className="flex items-center gap-3 panel p-3">
                <Avatar name={member.display_name} className="size-9 text-sm" />
                {member.profile_public ? (
                  <Link href={`/desenvolvedores/${member.profile_id}`} className="inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline">
                    {member.display_name}
                    <ExternalLink aria-hidden="true" className="size-3.5" />
                  </Link>
                ) : (
                  <span className="font-medium">{member.display_name}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
