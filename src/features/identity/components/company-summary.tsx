import { ExternalLink } from "lucide-react";
import { COMPANY_SIZE_LABELS } from "../constants";
import type { CompanyContact, CompanyProfile, CompanyStats } from "../server/queries";

const linkClass =
  "inline-flex w-fit items-center gap-2 rounded-lg border border-input px-3 py-2 text-sm outline-none transition-colors hover:border-primary hover:text-primary-text focus-visible:ring-3 focus-visible:ring-ring/50";

type Props = { profile: CompanyProfile | null; contact: CompanyContact | null | undefined; stats: CompanyStats | null };

/** Public facts of a company. Everything is declared by the company; Nova does not verify it. */
export function CompanySummary({ profile, contact, stats }: Props) {
  const facts = [
    ["Setor", profile?.sector],
    ["Fundação", profile?.founded_year ? String(profile.founded_year) : null],
    ["Tamanho", profile?.company_size ? COMPANY_SIZE_LABELS[profile.company_size] : null],
    ["Localização", profile?.location],
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));
  const links = [
    ["Site oficial", profile?.website_url],
    ["LinkedIn da empresa", profile?.linkedin_url],
  ].filter((link): link is [string, string] => Boolean(link[1]));
  // The database only returns the contact when the company published it, so a value here is public.
  const contacts = [
    ["E-mail", contact?.email ? { text: contact.email, href: `mailto:${contact.email}` } : null],
    ["Telefone", contact?.phone ? { text: contact.phone, href: `tel:${contact.phone.replace(/[^\d+]/g, "")}` } : null],
  ].filter((entry): entry is [string, { text: string; href: string }] => Boolean(entry[1]));

  return (
    <>
      {stats ? (
        <dl className="grid grid-cols-2 divide-x divide-border panel text-center">
          <div className="grid gap-1 p-4">
            <dd className="font-heading text-3xl font-semibold">{stats.published_projects}</dd>
            <dt className="text-sm text-muted-foreground">{stats.published_projects === 1 ? "projeto publicado" : "projetos publicados"}</dt>
          </div>
          <div className="grid gap-1 p-4">
            <dd className="font-heading text-3xl font-semibold">{stats.completed_projects}</dd>
            <dt className="text-sm text-muted-foreground">{stats.completed_projects === 1 ? "projeto concluído na Nova" : "projetos concluídos na Nova"}</dt>
          </div>
        </dl>
      ) : null}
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
      {contacts.length > 0 ? (
        <section aria-labelledby="contato" className="grid gap-2">
          <h2 id="contato" className="text-lg font-medium">
            Contato comercial
          </h2>
          <dl className="grid gap-2">
            {contacts.map(([label, entry]) => (
              <div key={label} className="flex flex-wrap gap-x-3">
                <dt className="text-muted-foreground">{label}</dt>
                <dd>
                  <a href={entry.href} className="text-primary-text underline underline-offset-4">
                    {entry.text}
                  </a>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </>
  );
}
