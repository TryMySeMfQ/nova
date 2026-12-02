/**
 * Structured logging of AI calls, tools and errors: one JSON line per event, so the host
 * (the platform's log drain) can search it. User text, tool payloads and secrets are never
 * logged: only sizes, names, codes, token counts and durations.
 */
export type AiLogger = {
  event(name: string, fields?: Record<string, unknown>): void;
};

// Credential-like field names only. Token COUNTS (tokens, inputTokens, outputTokens) are metrics
// and must stay readable, so a bare "token" is matched only as a whole name or with a credential prefix.
const SECRET_KEY =
  /api[_-]?key|secret|password|passwd|authorization|cookie|^token$|(access|refresh|session|auth|bearer|id)[_-]?token|private[_-]?key/i;
const MAX_STRING = 200;

/** Redacts secret-looking keys and truncates long strings, as a last line of defence. */
export function redact(fields: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (SECRET_KEY.test(key)) out[key] = "[redacted]";
    else if (typeof value === "string") out[key] = value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
    else out[key] = value;
  }
  return out;
}

export const consoleLogger: AiLogger = {
  event(name, fields = {}) {
    const line = JSON.stringify({ ts: new Date().toISOString(), event: name, ...redact(fields) });
    if (name.endsWith(".error")) console.error(line);
    else console.info(line);
  },
};

/** Collects events in memory (tests and evals). */
export function memoryLogger(): AiLogger & { events: { name: string; fields: Record<string, unknown> }[] } {
  const events: { name: string; fields: Record<string, unknown> }[] = [];
  return {
    events,
    event(name, fields = {}) {
      events.push({ name, fields: redact(fields) });
    },
  };
}
