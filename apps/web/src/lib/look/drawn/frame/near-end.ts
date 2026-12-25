/**
 * The land a page ends in is a picture nobody sees until they are down there,
 * and on a slow line it was fetched beside the scripts that make the page
 * work. It is fetched when the end of the page is a screen away
 * (`data-near` on the org layout, `styles/ground.css`), once for the visit.
 */
export function nearEnd(mark: HTMLElement): (() => void) | undefined {
  const layout = mark.closest<HTMLElement>('.org-layout');
  if (!layout || layout.dataset.near === '') return;
  const near = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      layout.dataset.near = '';
      near.disconnect();
    },
    { rootMargin: '0px 0px 100% 0px' }
  );
  near.observe(mark);
  return () => near.disconnect();
}
