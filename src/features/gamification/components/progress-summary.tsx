import { levelName } from "../constants";
import type { Progress } from "../server/queries";
import { ProgressBar } from "./progress-bar";

const numberFormat = new Intl.NumberFormat("pt-BR");

/** Level, XP and the distance to the next level. Private: shown only to its owner (D-66). */
export function ProgressSummary({ progress }: { progress: Progress }) {
  const { xp, level, level_floor: floor, next_level_at: next } = progress;
  const missing = next === null ? 0 : next - xp;

  const percent = next === null ? 100 : Math.round(((xp - floor) / Math.max(next - floor, 1)) * 100);

  return (
    <section aria-labelledby="nivel" className="relative grid gap-5 overflow-hidden panel p-6 sm:p-8">
      <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-primary/20 blur-3xl" />
      <div className="relative flex flex-wrap items-center gap-x-6 gap-y-4">
        <div
          aria-hidden="true"
          className="grid size-24 shrink-0 place-items-center rounded-full p-1.5"
          style={{ background: `conic-gradient(var(--primary) ${percent}%, var(--muted) 0)` }}
        >
          <div className="grid size-full place-items-center rounded-full bg-card">
            <span className="font-heading text-4xl font-semibold">{level}</span>
          </div>
        </div>
        <div className="grid flex-1 gap-1">
          <h2 id="nivel" className="font-heading text-3xl font-semibold sm:text-4xl">
            Nível {level} · {levelName(level)}
          </h2>
          <p className="text-muted-foreground">
            <strong className="font-heading text-2xl font-semibold text-foreground">{numberFormat.format(xp)} XP</strong> no total
          </p>
        </div>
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
