/**
 * Session Visibility Sync — decision logic for re-validating the auth
 * session when a tab returns to the foreground.
 *
 * Extracted as a pure function so the rules can be exercised by unit tests
 * without a browser, a cookie jar, or a Svelte mount. The root layout calls
 * this on every `visibilitychange`-visible event and invalidates
 * `app:auth` based on the decision.
 *
 * Why two triggers?
 *   1. **Somebody else is here (same device)** — the page was made for one
 *      person and `codex-who` names another, or nobody: they signed in, out or
 *      over in another tab or space. Asked at once, whatever the cooldown. It
 *      only ASKS: a missing cookie proves nothing, and the answer brings it
 *      again (`$lib/server/session-cookies`). The page is loaded anew only when
 *      the server says so too.
 *      The session's own cookie cannot serve for this: it is `httpOnly`, so a
 *      page never sees it, there or gone (Codex-8edn4).
 *   2. **Unauthenticated re-check (cross-device / bfcache)** — when we
 *      currently think we are signed out, re-validate on visibility-return
 *      even if the cookie did not change. Catches Safari bfcache restoring a
 *      pre-login DOM snapshot, and same-device OAuth / magic-link flows where
 *      the cookie was written after our last observation. Throttled by
 *      `cooldownMs` so rapid tab-switches do not hammer the session endpoint.
 */

export type VisibilityState = 'visible' | 'hidden' | 'prerender';

type AuthRevalidationDecision =
  | { action: 'none' }
  | {
      action: 'invalidate';
      reason: 'somebody-else' | 'unauthenticated-recheck';
    };

interface AuthRevalidationInput {
  visibilityState: VisibilityState;
  /** Who is signed in, by the browser's cookie; null: nobody. */
  here: string | null;
  /** Whom the last server load was for; null: nobody. */
  madeFor: string | null;
  /** Current timestamp (ms). Injected for deterministic tests. */
  nowMs: number;
  /** Timestamp of the last revalidation trigger (ms). 0 if never. */
  lastRecheckMs: number;
  /** Throttle window for the unauthenticated re-check. */
  cooldownMs: number;
}

export function decideAuthRevalidation(
  input: AuthRevalidationInput
): AuthRevalidationDecision {
  if (input.visibilityState !== 'visible') {
    return { action: 'none' };
  }

  if (input.here !== input.madeFor) {
    return { action: 'invalidate', reason: 'somebody-else' };
  }

  if (!input.madeFor && input.nowMs - input.lastRecheckMs >= input.cooldownMs) {
    return { action: 'invalidate', reason: 'unauthenticated-recheck' };
  }

  return { action: 'none' };
}
