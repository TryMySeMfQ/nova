/**
 * Returns `value` only if it is a same-site relative path; otherwise the
 * fallback. Prevents open redirects through the `next` parameter.
 */
export function safeNext(value: unknown, fallback = "/perfil"): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  if (value.includes("\\")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(value)) return fallback;
  try {
    const url = new URL(value, "http://localhost");
    if (url.origin !== "http://localhost") return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
