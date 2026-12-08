import { levelName } from "../constants";
import type { Progress } from "../server/queries";
import { ProgressBar } from "./progress-bar";

const numberFormat = new Intl.NumberFormat("pt-BR");

/** Level, XP and the distance to the next level. Private: shown only to its owner (D-66). */
export function ProgressSummary({ progress }: { progress: Progress }) {
  const { xp, level, level_floor: floor, next_level_at: next } = progress;
  const missing = next === null ? 0 : next - xp;

  return (
    <section aria-labelledby="nivel" className="grid gap-3 rounded-xl border border-border p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="nivel" className="text-lg font-medium">
          Nível {level} · {levelName(level)}
        </h2>
        <p className="text-sm text-muted-foreground">
          <strong className="text-foreground">{numberFormat.format(xp)} XP</strong> no total
        </p>
      </div>
      {next === null ? (
        <p className="text-sm text-muted-foreground">Você chegou ao nível mais alto. Continue entregando bem.</p>
      ) : (
        <>
          <ProgressBar value={xp - floor} max={next - floor} label={`Progresso até o nível ${levelName(level + 1)}`} />
          <p className="text-sm text-muted-foreground">
            Faltam {numberFormat.format(missing)} XP para o nível {level + 1} ({levelName(level + 1)}).
          </p>
        </>
      )}
      {progress.frozen ? (
        <p role="status" className="text-sm text-destructive">
          A gamificação da sua conta está congelada pela equipe da Nova e não muda até uma revisão.
        </p>
      ) : null}
    </section>
  );
}
