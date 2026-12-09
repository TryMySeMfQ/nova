import { BRAZIL_TIME_ZONE } from "@/features/gamification/constants";

const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: BRAZIL_TIME_ZONE });
const shortDay = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: BRAZIL_TIME_ZONE });
const longDay = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: BRAZIL_TIME_ZONE });
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: BRAZIL_TIME_ZONE });

export const messageTime = (iso: string) => time.format(new Date(iso));

const daysBetween = (iso: string, now: Date) =>
  Math.round((Date.parse(dayKey.format(now)) - Date.parse(dayKey.format(new Date(iso)))) / 86_400_000);

/** "14:32" today, "Ontem", or "12 dez." for the list of conversations. */
export function listTime(iso: string, now = new Date()) {
  const days = daysBetween(iso, now);
  if (days <= 0) return messageTime(iso);
  return days === 1 ? "Ontem" : shortDay.format(new Date(iso));
}

/** The separator between days inside a conversation. */
export function dayLabel(iso: string, now = new Date()) {
  const days = daysBetween(iso, now);
  if (days <= 0) return "Hoje";
  return days === 1 ? "Ontem" : longDay.format(new Date(iso));
}

export const sameDay = (a: string, b: string) => dayKey.format(new Date(a)) === dayKey.format(new Date(b));
