import "server-only";
import { createNonceStore } from "../confirmation";
import { createPersistentRateLimiter } from "./persistent-rate-limit";

/**
 * Rate limits are persistent (shared by all instances, `consume_rate_limit` in Postgres). Only the
 * confirmation nonces stay per instance. The spending limit at the provider is still the hard stop
 * (docs/specs/ai-assistant.md, section 14).
 */
// 10 assistant turns per person every 10 minutes.
export const chatLimiter = createPersistentRateLimiter({ name: "ai-chat", max: 10, windowMs: 10 * 60 * 1000 });
// 20 confirmations/saves per person every 10 minutes.
export const confirmLimiter = createPersistentRateLimiter({ name: "ai-confirm", max: 20, windowMs: 10 * 60 * 1000 });
export const nonces = createNonceStore();
