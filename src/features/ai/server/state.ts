import "server-only";
import { createNonceStore } from "../confirmation";
import { createRateLimiter } from "../rate-limit";

/**
 * Per-instance state. On a serverless host each instance keeps its own counters, so the real
 * ceilings are "limit x instances": the spending limit at the provider is the hard stop
 * (docs/specs/ai-assistant.md, section 14).
 */
// 10 assistant turns per person every 10 minutes.
export const chatLimiter = createRateLimiter({ max: 10, windowMs: 10 * 60 * 1000 });
// 20 confirmations/saves per person every 10 minutes.
export const confirmLimiter = createRateLimiter({ max: 20, windowMs: 10 * 60 * 1000 });
export const nonces = createNonceStore();
