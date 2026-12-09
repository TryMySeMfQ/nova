/** The Nova mark: a star with an orbit and a point on it, the same picture the home page opens with. */
export function NovaMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true" className={className}>
      <ellipse cx="14" cy="14" rx="12" ry="5" transform="rotate(-28 14 14)" fill="none" stroke="var(--info)" strokeWidth="1.4" opacity="0.9" />
      <circle cx="14" cy="14" r="4.2" fill="var(--primary)" />
      <circle cx="14" cy="14" r="2" fill="var(--foreground)" opacity="0.9" />
      <circle cx="23.2" cy="9.2" r="1.9" fill="var(--success)" />
    </svg>
  );
}
