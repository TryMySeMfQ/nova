import { Check, Circle } from "lucide-react";
import Link from "next/link";
import { MISSIONS } from "../constants";

/** First steps. A mission is done when its badge has been earned. */
export function MissionsList({ earnedBadges }: { earnedBadges: Set<string> }) {
  const done = MISSIONS.filter((mission) => earnedBadges.has(mission.badge)).length;
  const current = MISSIONS.find((mission) => !earnedBadges.has(mission.badge))?.badge;

  return (
    <section aria-labelledby="missoes" className="grid gap-3">
      <h2 id="missoes" className="text-lg font-medium">
        Missões ({done} de {MISSIONS.length})
      </h2>
      <ul className="grid gap-2">
        {MISSIONS.map((mission) => {
          const complete = earnedBadges.has(mission.badge);
          const Icon = complete ? Check : Circle;
          const isCurrent = mission.badge === current;
          return (
            <li
              key={mission.badge}
              className={`flex items-start gap-3 panel p-4 ${isCurrent ? "border-primary bg-primary/10" : ""} ${complete ? "bg-background" : ""}`}
            >
              <Icon aria-hidden="true" className={`mt-0.5 size-5 shrink-0 ${complete ? "text-success" : "text-muted-foreground"}`} />
              <div className="grid gap-1">
                <p className="font-medium">
                  {mission.title} <span className="sr-only">{complete ? "(concluída)" : "(pendente)"}</span>
                </p>
                <p className="text-sm text-muted-foreground">{mission.hint}</p>
                {complete ? null : (
                  <Link
                    href={mission.href}
                    className={
                      isCurrent
                        ? "mt-1 inline-flex h-9 w-fit items-center rounded-xl bg-primary px-3 text-sm font-medium text-primary-foreground"
                        : "text-sm text-primary-text underline underline-offset-4"
                    }
                  >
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
