/**
 * An error from a non-Anthropic provider, reduced to what the agent and the fallback need.
 * It never carries the provider's response body or the request (they could echo user text or keys).
 * `status` is the HTTP status, or 0 when the provider could not be reached at all.
 */
export class ProviderError extends Error {
  constructor(
    readonly provider: string,
    readonly status: number,
    readonly kind: string,
  ) {
    super(`${provider} request failed (${status || "network"}: ${kind})`);
    this.name = "ProviderError";
  }
}
