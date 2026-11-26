/**
 * Parses a Brazilian money string into cents. Accepts "1500", "1500,50",
 * "1.500,50", "R$ 1.500,50" and "1500.50". Returns null when it is not a
 * valid positive amount.
 */
export function parseBrlToCents(input: string): number | null {
  const cleaned = input.replace(/R\$/gi, "").replace(/\s/g, "");
  if (cleaned === "" || /[^0-9.,]/.test(cleaned)) return null;

  let normalized: string;
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  if (lastComma !== -1) {
    // Comma is the decimal separator; dots are thousands separators.
    if (lastDot > lastComma) return null;
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (lastDot !== -1) {
    // Only dots: a single dot followed by 1 or 2 digits is a decimal separator.
    const decimals = cleaned.length - lastDot - 1;
    const isDecimal = cleaned.indexOf(".") === lastDot && decimals >= 1 && decimals <= 2;
    normalized = isDecimal ? cleaned : cleaned.replace(/\./g, "");
  } else {
    normalized = cleaned;
  }

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const cents = Math.round(Number(normalized) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatCents(cents: number): string {
  return BRL.format(cents / 100);
}

export function formatRange(minCents: number, maxCents: number): string {
  return minCents === maxCents
    ? formatCents(minCents)
    : `${formatCents(minCents)} a ${formatCents(maxCents)}`;
}

/** Cents to the plain "1500,00" form used to pre-fill form fields. */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}
