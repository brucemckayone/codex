/**
 * Read the page as it scrolls, at most once a frame: `read` runs now, then on
 * the frame after each scroll (a scroll-spy reading a few rectangles). Run in
 * an effect, the first read is part of it, so what it reads is tracked as
 * before. Returns the teardown: the listener goes, and a read still waiting
 * for its frame is called off.
 *
 * `inner`: also when something in the page scrolls by itself (a phone's peek),
 * which does not bubble, so it is heard on its way in.
 */
export function onScrollFrame(
  read: () => void,
  { inner = false }: { inner?: boolean } = {}
): () => void {
  let frame = 0;
  const spy = () => {
    frame = 0;
    read();
  };
  const onScroll = () => {
    if (!frame) frame = requestAnimationFrame(spy);
  };
  read();
  const hears = { passive: true, capture: inner };
  window.addEventListener('scroll', onScroll, hears);
  return () => {
    window.removeEventListener('scroll', onScroll, hears);
    if (frame) cancelAnimationFrame(frame);
  };
}
