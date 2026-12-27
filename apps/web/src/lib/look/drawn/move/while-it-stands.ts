let land: (() => void) | undefined;

/**
 * What is moving ends, and the new page is simply there. For a page that opens
 * part way down: the move has measured it at its top, and would bring what
 * stands there across what they came to.
 */
export const landMove = (): void => land?.();

/**
 * The look draws the moves between its pages while its frame stands, and
 * gives them back when that goes: `onMount(drawMoves)`. The engine is read
 * once the page is up, so nobody waits for it. Until then, and if it never
 * comes, a page arrives as everywhere else.
 */
export function drawMoves(): () => void {
  let gone = false;
  let giveBack: (() => void) | undefined;
  import('./move').then(
    ({ attach, landNow }) => {
      land = landNow;
      if (!gone) giveBack = attach();
    },
    () => {}
  );
  return () => {
    gone = true;
    giveBack?.();
  };
}
