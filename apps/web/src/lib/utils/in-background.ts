/**
 * Read what a place may want next, in the background (Codex-4mxee.10.18
 * step 7): search's screen (`SearchScreenHost`) and the held pages
 * (`PieceHoldHost`). One rule for both, so neither competes with the place
 * being drawn:
 *
 * - never before the window's load: by then the first place is drawn and
 *   usable, and what it streams is in;
 * - then at the browser's first idle moment, or by `BY_MS` after the load
 *   on a place that keeps it busy (a world drawn: a phone's For you was
 *   never idle for over two minutes);
 * - Safari has no idle callback: `SAFARI_MS` after the load.
 *
 * A move to another place, long after the load, waits only for the idle.
 * Returns a cancel.
 */
const BY_MS = 2000;
const SAFARI_MS = 1000;

export function inBackground(read: () => void): () => void {
  let idle: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const loaded = () => {
    if (typeof requestIdleCallback === 'function') {
      idle = requestIdleCallback(read, { timeout: BY_MS });
    } else {
      timer = setTimeout(read, SAFARI_MS);
    }
  };
  if (document.readyState === 'complete') loaded();
  else window.addEventListener('load', loaded, { once: true });
  return () => {
    window.removeEventListener('load', loaded);
    if (idle !== undefined) cancelIdleCallback(idle);
    clearTimeout(timer);
  };
}
