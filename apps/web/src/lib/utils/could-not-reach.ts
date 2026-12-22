/**
 * Whether a failure is the network, not the server (Codex-4mxee.10.9).
 *
 * With the network off, play, follow and buy say the server could not be
 * reached (`m.offline_could_not_reach()`), not a server's error or the
 * browser's "Failed to fetch". Two signs: the browser says it is offline, or
 * `fetch` itself threw, which it does, as a TypeError, only when no answer
 * came back. Each browser words that TypeError its own way.
 */

const FETCH_FAILED =
  /failed to fetch|networkerror|load failed|network request failed/i;

export function couldNotReach(error?: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    return true;
  return error instanceof TypeError && FETCH_FAILED.test(error.message);
}

/** The part of SvelteKit's `ActionResult` the buy button reads. */
interface PurchaseResult {
  type: string;
  data?: { sessionUrl?: string } | Record<string, unknown>;
  error?: unknown;
}

/**
 * What the buy button does once its form has posted: go to checkout, say the
 * server was not reached (keeping the page: SvelteKit's `update()` would swap
 * it for the error page), or leave the rest to the form's own `update()`.
 */
export function purchaseOutcome(
  result: PurchaseResult
): 'checkout' | 'unreachable' | 'update' {
  const sessionUrl = (result.data as { sessionUrl?: string } | undefined)
    ?.sessionUrl;
  if (result.type === 'success' && sessionUrl) return 'checkout';
  if (result.type === 'error' && couldNotReach(result.error)) {
    return 'unreachable';
  }
  return 'update';
}
