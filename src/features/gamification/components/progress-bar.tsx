type ProgressBarProps = { value: number; max: number; label: string };

/** The number is always written next to the bar, so progress never depends on color or shape alone. */
export function ProgressBar({ value, max, label }: ProgressBarProps) {
  const percent = max <= 0 ? 100 : Math.min(100, Math.round((value / max) * 100));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={`${percent}%`}
      className="h-3 w-full overflow-hidden rounded-full bg-muted"
    >
      <div className="h-full rounded-full bg-gradient-to-r from-primary to-info transition-[width] duration-300 [animation:bar-fill_900ms_ease-out_both] motion-reduce:transition-none" style={{ width: `${percent}%` }} />
    </div>
  );
}
