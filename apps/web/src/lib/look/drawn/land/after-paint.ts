/**
 * What draws a page begins once the page itself has been painted, and no
 * sooner: nothing of it stands before the words. This is small enough to come
 * with the page; what it begins is read by then.
 */
import { logger } from '$lib/observability';

/** A frame, and then a turn after it. */
function painted(gone: AbortSignal): Promise<void> {
  return new Promise((done) => {
    let turn: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => {
      turn = setTimeout(done, 0);
    });
    gone.addEventListener(
      'abort',
      () => {
        cancelAnimationFrame(frame);
        clearTimeout(turn);
      },
      { once: true }
    );
  });
}

/**
 * Reads a drawing after the page is painted, and starts it. Answers with what
 * lets go of it, for `onMount` to give back: whenever they leave, before it
 * was read, while it is, or after. One that cannot be read leaves the page as
 * it was sent.
 */
export function oncePainted(
  begin: (gone: AbortSignal) => Promise<{ stop(): void } | undefined>
): () => void {
  const leaving = new AbortController();
  const { signal: gone } = leaving;
  let drawing: { stop(): void } | undefined;
  void painted(gone)
    .then(() => begin(gone))
    .then(
      (begun) => {
        if (gone.aborted) begun?.stop();
        else drawing = begun;
      },
      (error: unknown) => {
        logger.warn('scene.not_read', { error: String(error) });
      }
    );
  return () => {
    leaving.abort();
    drawing?.stop();
  };
}
