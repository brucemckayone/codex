/**
 * A page opened at the address of a search (`./address`): Search opens over
 * it, as if it had been opened there. Small, and apart from the rest, for it
 * is in the frame's own scripts and Search is not.
 */
import { afterNavigate, replaceState } from '$app/navigation';
import { page } from '$app/state';

/** How the address of a search begins. */
export const START = '#search=';

let taken = '';

/**
 * Call it while the frame is made. `open` is asked once a page has been
 * entered at such an address. The address is handed on to Search's own step
 * in history, and the page keeps its own, so Back from Search is the page.
 * Back and Forward are not this: the step they land on opens what was open.
 */
export function onSought(open: () => void) {
  afterNavigate(({ type }) => {
    if (type === 'popstate' || !location.hash.startsWith(START)) return;
    taken = location.hash;
    replaceState(location.pathname + location.search, page.state);
    open();
  });
}

/** The search to begin with: the one the page was opened at, once; else the one in the address now. */
export function soughtNow(): string {
  const hash = taken || location.hash;
  taken = '';
  return hash;
}
