/**
 * A page opened at the address of a search (`./address`): Search opens over
 * it, as if it had been opened there. Small, and apart from the rest, for it
 * is in the frame's own scripts and Search is not.
 */
import { onMount } from 'svelte';
import { afterNavigate, replaceState } from '$app/navigation';
import { page } from '$app/state';

/** How the address of a search begins. */
export const START = '#search=';

let taken = '';

/**
 * Call it while the frame is made. `open` is asked once a page has been
 * entered at such an address. The address is handed on to Search's own step
 * in history, and the page keeps its own, so Back from Search is the page.
 * A step that opens Search already (`page.state.frame`) is left to do so.
 */
export function onSought(open: () => void) {
  const ask = () => {
    if (page.state.frame || !location.hash.startsWith(START)) return;
    taken = location.hash;
    replaceState(location.pathname + location.search, page.state);
    open();
  };
  // The first page is asked a turn after this is drawn, not as Kit says
  // "enter": it says so before its router is up, and an address written then is
  // refused, which leaves the router down for good. The app draws in parts, so
  // it may also have been said before this was here.
  onMount(() => {
    const soon = setTimeout(ask);
    return () => clearTimeout(soon);
  });
  afterNavigate(({ type }) => {
    if (type !== 'enter' && type !== 'popstate') ask();
  });
}

/** The search to begin with: the one the page was opened at, once; else the one in the address now. */
export function soughtNow(): string {
  const hash = taken || location.hash;
  taken = '';
  return hash;
}
