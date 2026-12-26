/**
 * What was chosen comes into sight: its list goes up to the top of the
 * screen, or on a narrow one to just under the bar. Never as Back is pressed,
 * nor as the page is opened, and never under a sheet: then when it goes.
 *
 * Call it while the page is made.
 */
import { afterNavigate } from '$app/navigation';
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
  sheet: () => boolean;
}

export function toTheList({ top, chosen, far, sheet }: Of): void {
  function go() {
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
    if (chosen() && (narrow || far()) && window.scrollY < at - 30) {
      window.scrollTo({
        top: at,
        behavior: reducedMotion() ? 'instant' : 'smooth',
      });
    } else if (window.scrollY > at) {
      window.scrollTo({ top: at, behavior: 'instant' });
    }
  }
  let waits = false;
  afterNavigate(({ type }) => {
    if (type === 'enter' || type === 'popstate') return;
    if (sheet()) waits = true;
    else go();
  });
  $effect(() => {
    if (sheet() || !waits) return;
    waits = false;
    onceStill(go);
  });
}
