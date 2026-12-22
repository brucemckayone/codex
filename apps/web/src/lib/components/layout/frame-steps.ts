/**
 * Back steps through what you opened (Codex-4mxee.4.5, round 9). For someone
 * inside, each sheet (You) and the search is a history step, made with
 * SvelteKit's shallow routing (`pushState`, `page.state.frame`), so on a
 * phone Back closes it before it leaves the page.
 *
 * - Opening one pushes a step (or swaps an open one in place, so one Back
 *   still closes it).
 * - Closing it with its own controls (the X, Escape, a pull down) goes Back,
 *   spending that step.
 * - Closing it because something in it was opened (a result, a link) keeps
 *   the step: the new page goes on top, and Back returns to it, as round 9
 *   decided for search ("Back from that topic returns to search").
 *
 * (A "view" inside a page is a step too in the prototype; the app has none
 * yet. Epics 5 to 7 add views, and add them here.)
 *
 * A piece's peek (Codex-4mxee.9.1) is a step of its own, `piece`: it is not
 * a sheet of the frame, so it opens neither of these, and Back from it lands
 * on whichever was open under it.
 */

/** The steps of the frame: `App.PageState['frame']`. */
export type FrameStep = 'you' | 'search';
/** What a history entry holds open: a frame step, or a piece's peek. */
export type OpenStep = FrameStep | 'piece';
export type StepMove = 'push' | 'replace' | 'back' | null;

export function openStepMove(
  step: FrameStep,
  current: OpenStep | undefined
): StepMove {
  if (current === step) return null;
  return current ? 'replace' : 'push';
}

export function closeStepMove(
  step: FrameStep,
  current: OpenStep | undefined,
  leaving: boolean
): StepMove {
  if (leaving || current !== step) return null;
  return 'back';
}

/** What is open on the history entry you are on. */
export function stepsOpen(
  current: OpenStep | undefined
): Record<FrameStep, boolean> {
  return { search: current === 'search', you: current === 'you' };
}
