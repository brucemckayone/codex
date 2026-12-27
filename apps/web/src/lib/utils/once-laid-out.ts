/**
 * Once the page has been laid out, and before it is painted: where something
 * stands can be asked for nothing then. Asked while a new page is still being
 * put together, it makes the browser style and lay out all of it there and
 * then, and again for the next who asks: on a slow phone a tenth of a second
 * each. Returns how to call it off.
 */
export function onceLaidOut(then: () => void): () => void {
  // An observer reports once as it begins, in just that turn.
  const watch = new ResizeObserver(() => {
    watch.disconnect();
    then();
  });
  watch.observe(document.documentElement);
  return () => watch.disconnect();
}
