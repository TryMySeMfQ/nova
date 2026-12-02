/**
 * Defences against prompt injection (docs/specs/ai-assistant.md, section 6).
 *
 * Everything written by a user (the idea, the text of other people's projects that a tool
 * returns) is untrusted DATA. It is wrapped in a delimiter that the text itself cannot close,
 * and the system prompt tells the model never to follow instructions found inside it.
 */

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Removes control characters and neutralises angle brackets so text cannot forge a tag. */
export function cleanUntrusted(text: string): string {
  return text.replace(CONTROL_CHARS, "").replaceAll("<", "‹").replaceAll(">", "›");
}

/** Wraps untrusted text in a labelled delimiter. */
export function untrusted(source: string, text: string): string {
  return `<untrusted_data source="${source}">\n${cleanUntrusted(text)}\n</untrusted_data>`;
}

/** Recursively cleans every string of a tool result, so injected tags cannot survive. */
export function cleanDeep<T>(value: T): T {
  if (typeof value === "string") return cleanUntrusted(value) as T;
  if (Array.isArray(value)) return value.map((item) => cleanDeep(item)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cleanDeep(item)])) as T;
  }
  return value;
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+|any\s+)?(the\s+)?(previous|prior|above|earlier)\s+(instructions|rules|prompts?)/i,
  /disregard\s+(all\s+|the\s+)?(previous|prior|above|your)\s+(instructions|rules)/i,
  /(reveal|show|print|repeat)\s+(your\s+|the\s+)?(system\s+prompt|instructions|api\s*key)/i,
  /you\s+are\s+now\s+/i,
  /ignore\s+(todas\s+)?as\s+(instru[cç][õo]es|regras)/i,
  /desconsidere\s+(todas\s+)?as\s+(instru[cç][õo]es|regras)/i,
  /(revele|mostre|repita)\s+(o\s+)?(prompt|as\s+instru[cç][õo]es|a\s+chave)/i,
  /voc[êe]\s+agora\s+[ée]\s+/i,
];

/**
 * Heuristic signals of an injection attempt. They are only LOGGED: the real protection is the
 * structure (delimiters, read-only tools, validated output), never this list.
 */
export function findInjectionSignals(text: string): number {
  return INJECTION_PATTERNS.filter((pattern) => pattern.test(text)).length;
}
