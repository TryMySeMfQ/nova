import { iconFor } from "../constants";
import type { BadgeDef } from "../server/queries";

/** Only the badges the developer chose to show. No XP and no level, so it cannot become a ranking (D-66). */
export function PublicBadges({ badges }: { badges: BadgeDef[] }) {
  if (badges.length === 0) return null;

  return (
    <section aria-labelledby="medalhas-perfil" className="grid gap-3">
      <h2 id="medalhas-perfil" className="text-lg font-medium">
        Medalhas
      </h2>
      <ul className="flex flex-wrap gap-3">
        {badges.map((badge) => {
          const Icon = iconFor(badge.icon);
          return (
            <li key={badge.code} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2" title={badge.description}>
              <Icon aria-hidden="true" className="size-5 text-success" />
              <span className="grid">
                <span className="font-medium">{badge.name}</span>
                <span className="text-xs text-muted-foreground">{badge.criterion}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
