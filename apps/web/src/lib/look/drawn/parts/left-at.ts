/**
 * Where things stood on a page as somebody left it, for when they come Back
 * to it, or go Forward: how far along a row was, which of their portals was in
 * view. Kept by the step of history and not by the address, so a page they
 * come to anew begins as it always does. For as long as this document lives,
 * and nowhere else.
 *
 * A step's own key (`navigation.currentEntry.key`) is never given twice. A
 * browser without it keeps nothing, and everything begins at its start.
 */

/** The steps it is kept for. */
const STEPS = 50;

/** What is used of `window.navigation`, which TypeScript does not know yet. */
interface Steps extends EventTarget {
  readonly currentEntry: NavigationHistoryEntry | null;
}
interface Leaving extends Event {
  readonly from: NavigationHistoryEntry;
  readonly navigationType: NavigationType | null;
}

/** What stands on the page now, each asked where it is as the page is left. */
const standing = new Map<string, () => unknown>();
const left = new Map<string, { path: string; places: Map<string, unknown> }>();
let listening = false;

const steps = (): Steps | null =>
  (globalThis as { navigation?: Steps }).navigation ?? null;

/**
 * The step has changed and the page has not: Kit draws the next one after
 * this, so all of it is still there to be asked.
 */
function leave(event: Event) {
  const { from, navigationType } = event as Leaving;
  // The same step under another address: nobody has left.
  if (navigationType === 'replace' || !from.url) return;
  const places = new Map<string, unknown>();
  for (const [name, where] of standing) {
    const at = where();
    if (at !== null) places.set(name, at);
  }
  left.delete(from.key);
  if (places.size === 0) return;
  left.set(from.key, { path: new URL(from.url).pathname, places });
  const oldest = left.keys().next().value;
  if (left.size > STEPS && oldest !== undefined) left.delete(oldest);
}

/**
 * Asks `where` as the page is left; null is "at its start". `name` is its own
 * on the page. Run in a component's effect; returns how to stop.
 */
export function tellsWhere<T>(name: string, where: () => T | null): () => void {
  if (!listening) {
    steps()?.addEventListener('currententrychange', leave);
    listening = steps() !== null;
  }
  standing.set(name, where);
  return () => {
    // The next page may have one of that name already.
    if (standing.get(name) === where) standing.delete(name);
  };
}

/** Where it stood when this step was left; null on a page they come to anew. */
export function leftAt<T>(name: string): T | null {
  const kept = left.get(steps()?.currentEntry?.key ?? '');
  if (kept?.path !== location.pathname) return null;
  return (kept.places.get(name) as T | undefined) ?? null;
}
