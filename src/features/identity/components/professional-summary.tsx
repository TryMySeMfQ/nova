import { ExternalLink } from "lucide-react";
import {
  AVAILABILITY_LABELS,
  EXPERIENCE_LABELS,
  WORK_MODE_LABELS,
} from "../constants";
import type { ProfessionalProfile } from "../server/queries";

const linkClass =
  "inline-flex w-fit items-center gap-2 rounded-lg border border-input px-3 py-2 text-sm outline-none transition-colors hover:border-primary hover:text-primary-text focus-visible:ring-3 focus-visible:ring-ring/50";

/** Public professional card of a developer. Renders nothing when nothing was informed. Levels are self-declared. */
export function ProfessionalSummary({ profile }: { profile: ProfessionalProfile | null }) {
  if (!profile) return null;

  const facts = [
    ["Especialidade", profile.specialty],
    ["Experiência (autodeclarada)", profile.experience_level ? EXPERIENCE_LABELS[profile.experience_level] : null],
    ["Disponibilidade", profile.availability ? AVAILABILITY_LABELS[profile.availability] : null],
    ["Preferência de trabalho", profile.work_mode ? WORK_MODE_LABELS[profile.work_mode] : null],
    ["Localização", profile.location],
    ["Idiomas", profile.languages?.join(", ") ?? null],
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));
  const links = [
    ["LinkedIn", profile.linkedin_url],
    ["Site", profile.website_url],
  ].filter((link): link is [string, string] => Boolean(link[1]));

  if (!profile.headline && facts.length === 0 && links.length === 0) return null;

  return (
    <section aria-labelledby="profissional" className="grid gap-4">
      <h2 id="profissional" className="text-lg font-medium">
        {profile.headline ?? "Perfil profissional"}
      </h2>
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
      {links.length > 0 ? (
        <ul className="flex flex-wrap gap-3">
          {links.map(([label, href]) => (
            <li key={label}>
              <a href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>
                {label}
                <ExternalLink aria-hidden="true" className="size-4" />
                <span className="sr-only">(abre em nova aba)</span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
