/**
 * Out of the phone's Menu by one of its links, a member's or a visitor's.
 *
 * The Menu is a step in the browser's history (the org layout's `setShown`).
 * Left under the page they went to, it was a Back that did nothing. So the
 * Menu shuts as it does by its Close, which takes its step back, and what they
 * chose goes on top of the page they are on, as from any link.
 *
 * The page is let go before that too. An open Menu holds it still, and "a part
 * of this page" (a visitor's Portals, on Explore) was gone to while it was
 * held: they stayed at its top.
 *
 * Never `replacestate`: Kit counts a pushed step and the page that replaces it
 * as one page, and Back then changed the address and left the page as it was.
 */
import { tick } from 'svelte';
import { goto } from '$app/navigation';
import { page } from '$app/state';

/** A browser that says nothing of having gone back: they go all the same. One that is only slow is waited for. */
const LATE_MS = 400;
const LATE_TIMES = 4;

interface Menu {
  /** Shut it, as its Close does. */
  shut: () => void;
  /** It is left for another site: its step is not one to come back to. */
  onleave?: () => void;
}

/**
 * For `onclickcapture`: the Menu is drawn outside the app's root, where Kit
 * follows a link before a plain `onclick` hears of it. Says whether they left.
 */
export function outOfMenu(event: MouseEvent, { shut, onleave }: Menu): boolean {
  const link = event.currentTarget;
  if (!(link instanceof HTMLAnchorElement) || event.button !== 0) return false;
  // Another tab: the browser's own, and this page stays as it is, its Menu open.
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return false;
  }
  if (link.origin !== location.origin) {
    onleave?.();
    shut();
    return true;
  }
  event.preventDefault();
  const { href } = link;
  let gone = false;
  const go = () => {
    if (gone) return;
    gone = true;
    removeEventListener('popstate', go);
    // Where they are already is no page to come back from.
    void goto(href, { replaceState: href === location.href });
  };
  if (page.state.frame === 'you') {
    // Kit hears it first, so the page is the one under the Menu by then.
    addEventListener('popstate', go);
    let times = 0;
    const late = () => {
      if (page.state.frame === 'you' && !gone && ++times < LATE_TIMES) {
        setTimeout(late, LATE_MS);
      } else go();
    };
    setTimeout(late, LATE_MS);
    shut();
  } else {
    shut();
    void tick().then(go);
  }
  return true;
}

/** Where the focus goes from a Menu that was left so: Kit gives it to the page they come to. */
export const nowhere = () => null;
