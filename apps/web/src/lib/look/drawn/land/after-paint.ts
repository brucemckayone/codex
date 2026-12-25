/**
 * Once what is on the page has been painted: a frame, and then a turn after
 * it. False when they left first. What draws the page begins here and no
 * sooner, so nothing of it stands before the words.
 */
export function afterPaint(gone: AbortSignal): Promise<boolean> {
  return new Promise((done) => {
    let frame = 0;
    let turn: ReturnType<typeof setTimeout> | undefined;
    gone.addEventListener(
      'abort',
      () => {
        cancelAnimationFrame(frame);
        clearTimeout(turn);
        done(false);
      },
      { once: true }
    );
    frame = requestAnimationFrame(() => {
      turn = setTimeout(() => done(!gone.aborted), 0);
    });
  });
}
