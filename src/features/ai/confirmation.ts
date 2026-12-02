import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { SaveDraft } from "./schemas";

/**
 * Explicit confirmation of a write (docs/specs/ai-assistant.md, section 4/9).
 *
 * The SERVER issues a token only after it validated the exact draft the client is about to
 * save, and the token is bound to: the signed-in user, a hash of that draft, a single-use
 * nonce and an expiry. The model never sees or produces tokens, so nothing it writes (or that
 * an injected text asks for) can authorise a save. Changing one character of the draft, using
 * another account, waiting too long or replaying the token all fail.
 */

export const CONFIRMATION_TTL_MS = 10 * 60 * 1000;

type Payload = { v: 1; uid: string; h: string; n: string; exp: number };

const b64 = (input: Buffer | string) => Buffer.from(input).toString("base64url");

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, sortKeys(item)]),
    );
  }
  return value;
}

/** Stable representation: the same draft always hashes the same, whatever the key order. */
export function draftHash(draft: SaveDraft): string {
  return createHash("sha256").update(JSON.stringify(sortKeys(draft))).digest("hex");
}

function sign(secret: string, payloadB64: string): string {
  return b64(createHmac("sha256", secret).update(payloadB64).digest());
}

export function issueConfirmation({
  secret,
  userId,
  draft,
  now = Date.now(),
  ttlMs = CONFIRMATION_TTL_MS,
}: {
  secret: string;
  userId: string;
  draft: SaveDraft;
  now?: number;
  ttlMs?: number;
}): { token: string; expiresAt: number } {
  const payload: Payload = { v: 1, uid: userId, h: draftHash(draft), n: randomUUID(), exp: now + ttlMs };
  const payloadB64 = b64(JSON.stringify(payload));
  return { token: `${payloadB64}.${sign(secret, payloadB64)}`, expiresAt: payload.exp };
}

export type ConfirmationCheck =
  | { ok: true; nonce: string; expiresAt: number }
  | { ok: false; reason: "malformed" | "bad_signature" | "expired" | "wrong_user" | "draft_mismatch" };

export function verifyConfirmation({
  secret,
  token,
  userId,
  draft,
  now = Date.now(),
}: {
  secret: string;
  token: string;
  userId: string;
  draft: SaveDraft;
  now?: number;
}): ConfirmationCheck {
  const [payloadB64, signature, ...rest] = token.split(".");
  if (!payloadB64 || !signature || rest.length > 0) return { ok: false, reason: "malformed" };

  const expected = Buffer.from(sign(secret, payloadB64));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, reason: "bad_signature" };

  let payload: Payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as Payload;
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (payload.v !== 1 || typeof payload.uid !== "string" || typeof payload.h !== "string" || typeof payload.n !== "string") {
    return { ok: false, reason: "malformed" };
  }
  if (payload.exp <= now) return { ok: false, reason: "expired" };
  if (payload.uid !== userId) return { ok: false, reason: "wrong_user" };
  if (payload.h !== draftHash(draft)) return { ok: false, reason: "draft_mismatch" };
  return { ok: true, nonce: payload.n, expiresAt: payload.exp };
}

/**
 * Single-use guard. In memory, so each server instance has its own: the database check for a
 * recent draft with the same title is the second layer against double submission.
 */
export function createNonceStore() {
  const used = new Map<string, number>();
  return {
    /** True the first time a nonce is consumed, false on any replay. */
    consume(nonce: string, expiresAt: number, now: number = Date.now()): boolean {
      for (const [key, exp] of used) if (exp <= now) used.delete(key);
      if (used.has(nonce)) return false;
      used.set(nonce, expiresAt);
      return true;
    },
    /** Frees a nonce when the write failed, so the client can retry. */
    release(nonce: string) {
      used.delete(nonce);
    },
  };
}

export type NonceStore = ReturnType<typeof createNonceStore>;
