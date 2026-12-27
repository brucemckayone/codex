/**
 * The app's one view-transition helper (Org Home epic 4, WP 4.1). Moving
 * between places is the quietest motion there is: a new place arrives with a
 * quick fade (`view-transitions.css`, timed by `--duration-fade`), never a
 * slide, and under Reduce Motion nothing moves at all.
 *
 * The root layout's `onNavigate` hands every navigation here. The decision
 * is a pure function of the navigation and the browser (`TransitionEnv`), so
 * it is tested without a browser.
 *
 * One move travels: into a topic, between topics, and out of one, the way
 * in grows into the topic's top (`topic-move.ts`, Codex-4mxee.6.3). It is
 * named only for the navigation that makes it, and under Reduce Motion or
 * without view transitions there is none, as there is no fade.
 *
 * A move between two of the org's places starts no transition at all: only
 * the place fades, on its own, and the frame around it stays live
 * (`place-move.ts`, Codex-4mxee.10.18).
 *
 * A space whose look draws its own moves has them asked first
 * (`own-moves.ts`); to and from anywhere else it is the fade, as ever.
 */
import type { OnNavigate } from '@sveltejs/kit';
import { type Moving, ownMoves } from './own-moves';
import { isPlaceMove } from './place-move';
import {
  documentScene,
  type MoveScene,
  stageMove,
  topicMoveOf,
} from './topic-move';

/** `document.startViewTransition`, as this helper calls it. */
type StartViewTransition = (
  update: () => Promise<void>
) => Pick<ViewTransition, 'ready' | 'finished' | 'skipTransition'>;

export interface TransitionEnv {
  /** The browser's `startViewTransition`, bound; undefined where it has none. */
  start: StartViewTransition | undefined;
  /** The person asked for less motion (read at the moment of the move). */
  reducedMotion: boolean;
  /**
   * The page a topic's move names its parts in (Codex-4mxee.6.3,
   * `topic-move.ts`); none, and every navigation is the plain fade.
   */
  scene?: MoveScene;
}

const REDUCE = '(prefers-reduced-motion: reduce)';

/**
 * Whether the reader asks for reduced motion, by their device or here
 * (`<html data-still>`, `./less-motion`), read when it is asked (a move, a
 * jump, a scroll into view): a move then lands at once. False where there
 * is nothing to ask (the server). Here, beside every move's own reading of
 * it, so no place loads a module of its own for it.
 */
export function reducedMotion(): boolean {
  if (typeof matchMedia !== 'function') return false;
  return (
    document.documentElement.hasAttribute('data-still') ||
    matchMedia(REDUCE).matches
  );
}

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
  const scene = documentScene(document);
  const start =
    typeof document.startViewTransition === 'function'
      ? (document.startViewTransition.bind(document) as StartViewTransition)
      : undefined;
  return { start, reducedMotion: reducedMotion(), scene };
}

type Navigation = Pick<OnNavigate, 'from' | 'to' | 'complete'> &
  Pick<Moving, 'type' | 'delta' | 'event'>;

/**
 * Fade between two places. Returns the promise SvelteKit's `onNavigate`
 * waits on (it resolves once the old view is captured), or undefined when
 * the move is not drawn: no destination, the same path (a query or hash
 * change), a move between two of the org's places (the place draws that
 * itself), no view transitions in this browser, or Reduce Motion. The
 * stylesheet's reduced-motion rule only shortened the fade; skipping the
 * transition outright also spares the snapshot of the whole page.
 *
 * A move the look draws itself holds nothing up: what is returned then is
 * what Kit runs once the new page is there, or nothing.
 */
export function pageTransition(
  navigation: Navigation,
  env: TransitionEnv = browserTransitionEnv()
): Promise<void> | (() => void) | undefined {
  const { start } = env;
  if (!navigation.to || env.reducedMotion) return;
  if (navigation.from?.url?.pathname === navigation.to.url?.pathname) return;
  // These need no view transitions, so they are asked before that is.
  const taken = ownMoves()?.(navigation);
  if (taken) return taken.land;
  if (!start) return;
  // Between two of the org's places nothing is pictured: the org layout
  // fades the place itself, as prototype H does (`place-move.ts`).
  if (isPlaceMove(navigation.from, navigation.to)) return;

  // Into a topic, across, or out of one: its two parts are named for this
  // navigation only, the old now, the new once the page has changed.
  const move = env.scene
    ? topicMoveOf(navigation.from?.url?.pathname, navigation.to.url?.pathname)
    : null;
  const staged = move && env.scene ? stageMove(move, env.scene) : null;

  return new Promise((resolve) => {
    try {
      const transition = start(async () => {
        resolve();
        await navigation.complete;
        staged?.land();
      });
      const safety = setTimeout(
        () => transition.skipTransition(),
        SKIP_AFTER_MS
      );
      // Skipped, it is never ready: the page is there all the same.
      transition.ready.catch(() => {});
      transition.finished
        .finally(() => {
          clearTimeout(safety);
          staged?.end();
        })
        .catch(() => {});
    } catch {
      // Throws while another transition is running: let the navigation go.
      staged?.end();
      resolve();
    }
  });
}
