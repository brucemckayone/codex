/**
 * Read the page as it scrolls, at most once a frame: `read` runs now, then on
 * the frame after each scroll (a scroll-spy reading a few rectangles). Run in
 * an effect, the first read is part of it, so what it reads is tracked as
 * before. Returns the teardown: the listener goes, and a read still waiting
 * for its frame is called off.
 */
export function onScrollFrame(read: () => void): () => void {
  let frame = 0;
  const spy = () => {
    frame = 0;
    read();
  };
  const onScroll = () => {
    if (!frame) frame = requestAnimationFrame(spy);
  };
  read();
  window.addEventListener('scroll', onScroll, { passive: true });
  return () => {
    window.removeEventListener('scroll', onScroll);
    if (frame) cancelAnimationFrame(frame);
  };
}
