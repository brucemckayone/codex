/**
 * What was chosen comes into sight: its list goes up to the top of the
 * screen, or on a narrow one to just under the bar. Never as Back is pressed,
 * nor as the page is opened, and never under a sheet: then when it goes.
 *
 * Chosen here, a wide window has the list beside the choices and stays where it
 * is. Somebody who ARRIVES with the choice made ("See what is for sale") has
 * seen no list yet: they are at it at once, at every width. So is who chose it
 * by a link that put the page back to its top: what they looked at has gone.
 *
 * Call it while the page is made.
 */
import { afterNavigate } from '$app/navigation';
import { KIND_ROUTE_LIST } from '$lib/kinds/view';
import { reducedMotion } from '$lib/motion/view-transition';
import { onceStill } from '../parts/step.svelte';
import { isNarrow } from './measure';

interface Of {
  /** What stands over the list. */
  top: () => HTMLElement | null;
  /** Something is chosen, so the list is what they came for. */
  chosen: () => boolean;
  /** From far above it, a wide window goes to it too. */
  far: () => boolean;
  /** The list is what somebody who arrives came for. All that is chosen, if not said. */
  came?: () => boolean;
  sheet: () => boolean;
}

/** Explore's own addresses, a kind's among them: from one to another is a choice, and nobody has arrived. */
const HERE = ['explore', ...KIND_ROUTE_LIST].map((place) => `/${place}`);

export function toTheList({
  top,
  chosen,
  far,
  came = chosen,
  sheet,
}: Of): void {
  function go(arrives = false, lost = false) {
    const over = top();
    if (!over) return;
    const narrow = isNarrow();
    const list = window.scrollY + over.getBoundingClientRect().bottom;
    // On a narrow window there is a bar. A visitor has one at every width, and
    // going up brings it back over the list; going down puts it away.
    const bar =
      narrow || window.scrollY > list
        ? (document.querySelector<HTMLElement>('.dr-bar, .vb')?.offsetHeight ??
          0)
        : 0;
    const at = list - bar;
    const goes = narrow || far() || (arrives && came());
    if (chosen() && goes && window.scrollY < at - 30) {
      window.scrollTo({
        top: at,
        // Who has just arrived has nothing to follow, nor who has lost their place.
        behavior: arrives || lost || reducedMotion() ? 'instant' : 'smooth',
      });
    } else if (window.scrollY > at) {
      window.scrollTo({ top: at, behavior: 'instant' });
    }
  }
  let waits = false;
  afterNavigate(({ type, from }) => {
    if (type === 'enter' || type === 'popstate') return;
    if (sheet()) {
      waits = true;
      return;
    }
    const arrives = !!from && !HERE.includes(from.url.pathname);
    // Kit has scrolled, and nothing is painted yet: nobody sees the top first.
    const was = from?.scroll?.y ?? window.scrollY;
    go(arrives, was - window.scrollY > 1);
  });
  $effect(() => {
    if (sheet() || !waits) return;
    waits = false;
    onceStill(() => go());
  });
}
