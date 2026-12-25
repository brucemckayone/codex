/**
 * A step within one page, for the engine: a portal has a home and its
 * practices at one address, told apart by its query, and going from the one to
 * the other is no navigation, so nobody asks the engine. The page asks here:
 *
 *   const steps = createSteps();
 *   onMount(steps.watch);
 *   steps.leave({ from, to, back, event })   before its view changes
 *   steps.land()                             the new view is there, at its own scroll
 *
 * It is then a move like any other (`./move`): the same soak, the same way
 * home on Back, and what both views name with `data-travels` goes between
 * them, whatever was pressed.
 */
import { page } from '$app/state';
import { ownMoves } from '$lib/motion/own-moves';
import { reducedMotion } from '$lib/motion/view-transition';

export interface Step {
  /** The two addresses, as links have them. */
  from: string;
  to: string;
  /** The browser did it: Back, or Forward. */
  back: boolean;
  /** The press. */
  event?: Event;
}

/**
 * Which way the browser went: it says only where it is now. Known from the
 * places they have been; anywhere else, and between two visits to the same
 * place, it is Back.
 */
export function createTrail() {
  let been: string[] = [];
  let at = 0;
  return {
    /** They pressed: what lay ahead is gone. */
    on(from: string, to: string): void {
      if (been[at] !== from) {
        been = [from];
        at = 0;
      }
      been = [...been.slice(0, at + 1), to];
      at += 1;
    },
    /** True when it was Back. */
    browser(to: string): boolean {
      if (been[at - 1] !== to) {
        if (been[at + 1] === to) {
          at += 1;
          return false;
        }
        been = [to];
        at = 1;
      }
      at -= 1;
      return true;
    },
  };
}

export function createSteps() {
  let land: (() => void) | undefined;
  const trail = createTrail();
  /** Where the page stood when the browser went: Kit scrolls it before it tells anybody. */
  let stood: number | null = null;

  return {
    watch(): () => void {
      const note = () => {
        stood = scrollY;
      };
      // On its way in, so it is before Kit's own.
      addEventListener('popstate', note, { capture: true });
      return () => removeEventListener('popstate', note, { capture: true });
    },
    leave(step: Step): void {
      const back = step.back && trail.browser(step.to);
      if (!step.back) trail.on(step.from, step.to);
      const was = step.back ? stood : null;
      stood = null;
      land = undefined;
      const draw = ownMoves();
      if (!draw || reducedMotion()) return;
      if (was !== null && was !== scrollY) {
        scrollTo({ top: was, behavior: 'instant' });
      }
      const end = (address: string) => ({
        url: new URL(address, location.href),
        route: { id: page.route?.id ?? null },
      });
      land = draw({
        from: end(step.from),
        to: end(step.to),
        type: step.back ? 'popstate' : 'link',
        delta: step.back ? (back ? -1 : 1) : undefined,
        event: step.event,
        complete: Promise.resolve(),
      })?.land;
    },
    land(): void {
      land?.();
      land = undefined;
    },
  };
}
