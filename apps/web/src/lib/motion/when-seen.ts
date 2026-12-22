/**
 * Calls `see` once for each element under `root` that matches, when it first
 * comes on screen: the reveal of a section that starts at opacity 0.
 *
 * Sections that land LATE are watched too, at any depth and whenever they come
 * (a streamed part, through `Awaits` or `{#await}`; a list drawn again). A page
 * that worked out for itself when its late parts would be there got it wrong
 * twice (2026-12-22): `Awaits` lands a part a little after its promise and
 * inside its own element, so the Front's and the pricing page's late sections
 * were never watched, and stayed invisible where they stood.
 *
 * @returns stops watching; call it when the page goes.
 */
export function whenSeen(
  root: Element,
  selector: string,
  see: (el: Element) => void,
  options?: IntersectionObserverInit
): () => void {
  const watched = new WeakSet<Element>();
  const screen = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      screen.unobserve(entry.target);
      see(entry.target);
    }
  }, options);
  const watch = () => {
    for (const el of root.querySelectorAll(selector)) {
      if (watched.has(el)) continue;
      watched.add(el);
      screen.observe(el);
    }
  };
  watch();
  const landed = new MutationObserver(watch);
  landed.observe(root, { childList: true, subtree: true });
  return () => {
    screen.disconnect();
    landed.disconnect();
  };
}
