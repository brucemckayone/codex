/**
 * A picture drawn by WebGL is gone from its canvas once it has been shown, so
 * it can only be copied in the turn it was drawn in. Whoever draws one says
 * here how it is drawn again, and the page that leaves keeps it.
 */
const draws = new WeakMap<HTMLCanvasElement, () => void>();

export function drawsAgain(canvas: HTMLCanvasElement, draw: () => void): void {
  draws.set(canvas, draw);
}

/** Whether there is a picture in it to copy, from here to the end of this turn. */
export function drawAgain(canvas: HTMLCanvasElement): boolean {
  const draw = draws.get(canvas);
  draw?.();
  // One nobody spoke for would come out black, unless it is not WebGL.
  return !!draw || !!canvas.getContext('2d');
}
