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
    ({ attach }) => {
      if (!gone) giveBack = attach();
    },
    () => {}
  );
  return () => {
    gone = true;
    giveBack?.();
  };
}
