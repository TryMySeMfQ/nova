type NovaMarkProps = {
  className?: string;
  /**
   * "tile" is the lime tile with the symbol, for headers and the vitrine register.
   * "shadow" adds the hard offset shadow (vitrine only).
   * "symbol" is the symbol alone, for places where the tile would be too heavy.
   */
  variant?: "tile" | "shadow" | "symbol";
};

/**
 * The Nova mark (provisional, direction C): a star with an orbit and a point on it, drawn with
 * ink outlines. The identity still needs validation (CLAUDE.md), so this is an adaptation of
 * the previous symbol, not a final logo.
 */
export function NovaMark({ className, variant = "tile" }: NovaMarkProps) {
  const symbol = (
    <>
      <ellipse cx="19" cy="19" rx="13" ry="5.5" transform="rotate(-28 19 19)" fill="none" stroke="var(--ink)" strokeWidth="2.5" />
      <circle cx="19" cy="19" r="6" fill="var(--brand-purple)" stroke="var(--ink)" strokeWidth="2.5" />
      <circle cx="29" cy="11.5" r="3" fill="var(--brand-blue)" stroke="var(--ink)" strokeWidth="2.2" />
    </>
  );

  if (variant === "symbol") {
    return (
      <svg viewBox="0 0 38 38" aria-hidden="true" className={className}>
        {symbol}
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={className}>
      {variant === "shadow" ? <rect x="6" y="6" width="32" height="32" rx="9" fill="var(--ink)" /> : null}
      <rect x="3" y="3" width="32" height="32" rx="9" fill="var(--lime)" stroke="var(--ink)" strokeWidth="2.5" />
      {symbol}
    </svg>
  );
}
