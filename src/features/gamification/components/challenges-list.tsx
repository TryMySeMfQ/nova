import { Badge } from "@/components/ui/badge";
import { BRAZIL_TIME_ZONE, CONDITION_LABEL } from "../constants";
import type { ChallengeView } from "../server/queries";
import { ProgressBar } from "./progress-bar";

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric", timeZone: BRAZIL_TIME_ZONE });

const statusOf = ({ done, ended }: ChallengeView) => {
  if (done) return "Concluído";
  return ended ? "Encerrado" : "Em andamento";
};

/** Time-limited challenges that have started, with the caller's progress (D-68). */
export function ChallengesList({ challenges }: { challenges: ChallengeView[] }) {
  return (
    <section aria-labelledby="desafios" className="grid gap-3">
      <h2 id="desafios" className="text-lg font-medium">
        Desafios
      </h2>
      {challenges.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">
          Não há desafios no momento. Quando a equipe da Nova criar um, ele aparece aqui.
        </p>
      ) : (
        <ul className="grid gap-3">
          {challenges.map((challenge) => {
            const status = statusOf(challenge);
            return (
              <li key={challenge.id} className="grid gap-2 rounded-xl border border-border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-medium">{challenge.title}</h3>
                  <Badge variant="outline" className={challenge.done ? "border-success text-success" : "text-muted-foreground"}>
                    {status}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">{challenge.description}</p>
                <ProgressBar value={challenge.progress} max={challenge.target} label={`Progresso em ${challenge.title}`} />
                <p className="text-sm text-muted-foreground">
                  {CONDITION_LABEL[challenge.condition_kind]}: {challenge.progress} de {challenge.target} · Bônus de {challenge.reward_xp} XP ·
                  De {dateFormat.format(new Date(challenge.starts_at))} a {dateFormat.format(new Date(challenge.ends_at))}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
