/**
 * The app's one view-transition helper (Org Home epic 4, WP 4.1). Moving
 * between places is the quietest motion there is: a new place arrives with a
 * quick fade (`view-transitions.css`, timed by `--duration-fade`), never a
 * slide, and under Reduce Motion nothing moves at all.
 *
 * The root layout's `onNavigate` hands every navigation here. The decision
 * is a pure function of the navigation and the browser (`TransitionEnv`), so
 * it is tested without a browser.
 */
import type { OnNavigate } from '@sveltejs/kit';

/** `document.startViewTransition`, as this helper calls it. */
type StartViewTransition = (
  update: () => Promise<void>
) => Pick<ViewTransition, 'finished' | 'skipTransition'>;

export interface TransitionEnv {
  /** The browser's `startViewTransition`, bound; undefined where it has none. */
  start: StartViewTransition | undefined;
  /** The person asked for less motion (read at the moment of the move). */
  reducedMotion: boolean;
}

const REDUCE = '(prefers-reduced-motion: reduce)';

/**
 * A DOM update that outlasts this is shown without its fade: skipping
 * completes the transition at once, so the page never waits on Chrome's own
 * four-second timeout.
 */
const SKIP_AFTER_MS = 800;

/** The browser's answer, read now. On the server: no transitions. */
export function browserTransitionEnv(): TransitionEnv {
  if (typeof document === 'undefined') {
    return { start: undefined, reducedMotion: true };
  }
  const start =
    typeof document.startViewTransition === 'function'
      ? (document.startViewTransition.bind(document) as StartViewTransition)
      : undefined;
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia(REDUCE).matches;
  return { start, reducedMotion };
}

type Navigation = Pick<OnNavigate, 'from' | 'to' | 'complete'>;

/**
 * Fade between two places. Returns the promise SvelteKit's `onNavigate`
 * waits on (it resolves once the old view is captured), or undefined when
 * the move is not drawn: no destination, the same path (a query or hash
 * change), no view transitions in this browser, or Reduce Motion. The
 * stylesheet's reduced-motion rule only shortened the fade; skipping the
 * transition outright also spares the snapshot of the whole page.
 */
export function pageTransition(
  navigation: Navigation,
  env: TransitionEnv = browserTransitionEnv()
): Promise<void> | undefined {
  const { start } = env;
  if (!navigation.to || !start || env.reducedMotion) return;
  if (navigation.from?.url?.pathname === navigation.to.url?.pathname) return;

  return new Promise((resolve) => {
    try {
      const transition = start(async () => {
        resolve();
        await navigation.complete;
      });
      const safety = setTimeout(
        () => transition.skipTransition(),
        SKIP_AFTER_MS
      );
      transition.finished.finally(() => clearTimeout(safety)).catch(() => {});
    } catch {
      // Throws while another transition is running: let the navigation go.
      resolve();
    }
  });
}
