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
  // The first page is entered before this is in it: Kit says so one microtask
  // after it begins to draw, and the app draws in parts. So it is asked here
  // too, a turn later, when the router is up.
  onMount(() => {
    const soon = setTimeout(ask);
    return () => clearTimeout(soon);
  });
  afterNavigate(({ type }) => {
    if (type !== 'popstate') ask();
  });
}

/** The search to begin with: the one the page was opened at, once; else the one in the address now. */
export function soughtNow(): string {
  const hash = taken || location.hash;
  taken = '';
  return hash;
}
