import { Check, Circle } from "lucide-react";
import Link from "next/link";
import { MISSIONS } from "../constants";

/** First steps. A mission is done when its badge has been earned. */
export function MissionsList({ earnedBadges }: { earnedBadges: Set<string> }) {
  const done = MISSIONS.filter((mission) => earnedBadges.has(mission.badge)).length;

  return (
    <section aria-labelledby="missoes" className="grid gap-3">
      <h2 id="missoes" className="text-lg font-medium">
        Missões ({done} de {MISSIONS.length})
      </h2>
      <ul className="grid gap-2">
        {MISSIONS.map((mission) => {
          const complete = earnedBadges.has(mission.badge);
          const Icon = complete ? Check : Circle;
          return (
            <li key={mission.badge} className="flex items-start gap-3 rounded-xl border border-border p-4">
              <Icon aria-hidden="true" className={`mt-0.5 size-5 shrink-0 ${complete ? "text-success" : "text-muted-foreground"}`} />
              <div className="grid gap-1">
                <p className="font-medium">
                  {mission.title} <span className="sr-only">{complete ? "(concluída)" : "(pendente)"}</span>
                </p>
                <p className="text-sm text-muted-foreground">{mission.hint}</p>
                {complete ? null : (
                  <Link href={mission.href} className="text-sm text-primary-text underline underline-offset-4">
                    Ir agora
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
