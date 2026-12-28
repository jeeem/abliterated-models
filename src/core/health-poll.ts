export const MIN_POLL_DELAY_MS = 2000;
export const MAX_POLL_DELAY_MS = 30000;

/**
 * Computes bounded exponential backoff delay for polling local Ollama recovery
 * without spamming localhost when Ollama is stopped.
 */
export function nextPollDelayMs(consecutiveFailures: number): number {
  const n = Math.max(0, Math.floor(consecutiveFailures));
  const raw = MIN_POLL_DELAY_MS * Math.pow(2, Math.min(n, 6));
  return Math.min(MAX_POLL_DELAY_MS, raw);
}
