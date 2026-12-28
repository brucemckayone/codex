/**
 * Sign out, from any control that offers it (Codex-4mxee.10.9).
 *
 * Signing out clears what THIS origin holds for the person before the
 * sign-out leaves the page. localStorage is kept per origin, and `/logout`
 * lands on this same origin only in a space; from the creators' pages it lands
 * on the platform's login page, whose `?logout=1` clear reaches the platform's
 * origin and no other. The root layout's owner check cannot catch what stays,
 * as a null user is not a sign-out signal (`reconcileStateOwner` in
 * `$lib/client/user-scoped-state.ts`). The press is the signal, so the clear
 * happens here, before the form posts, and once more as the page goes: the
 * answer takes a moment, and a read that lands in it (Saved, your plans) would
 * write the person's things back after the clear.
 *
 * Any other origin visited earlier in the session (another space, or the
 * platform when they sign out in a space) keeps its copy until the next user's
 * first visit there clears it (the `switched` branch of `reconcileStateOwner`).
 */

import { clearUserScopedState } from '$lib/client/user-scoped-state';
import { sendUnsyncedProgressNow } from '$lib/collections/progress-sync';
import { submitFormPost } from '$lib/utils/navigation';

/** The route that ends the session; every sign-out control goes through `signOut`. */
export const SIGN_OUT_ACTION = '/logout';

export function signOut(): void {
  // Unsynced progress goes first, while the session is still the person's:
  // the clear removes it, and the page-hide beacon would then find nothing.
  sendUnsyncedProgressNow();
  clearUserScopedState();
  addEventListener(
    'pagehide',
    () => {
      clearUserScopedState();
      // The browser may bring this page back whole, as it was left, and paint
      // it before a line of ours runs. So it is left with nothing to see
      // (`./whose-page` asks for it anew, or shows it if they are here still).
      document.documentElement.style.display = 'none';
    },
    { once: true }
  );
  submitFormPost(SIGN_OUT_ACTION);
}
