/**
 * The colour the page stands on, told now and whenever it changes: the paper
 * or the dark, by the theme, by the page (inside a portal, a recording, a film
 * in cinema, the lake before sunrise), or the front page's paper, which is the
 * same in both themes. All of them say it in one place, the layout's own
 * `--color-background` (`styles/tokens.css`), so no page is named here.
 *
 * It is asked once the page has been laid out, when the answer costs nothing.
 */
import { onceLaidOut } from '$lib/utils/once-laid-out';

/** What changes it, on the layout and on <html>. */
const ON_LAYOUT = ['data-ground', 'data-front', 'data-look'];
const ON_ROOT = ['data-theme'];

/** Returns how to stop. Where no look draws the page nothing is told. */
export function followGround(tell: (colour: string) => void): () => void {
  const layout = document.querySelector('.org-layout[data-look="drawn"]');
  if (!layout) return () => {};
  let callOff: (() => void) | undefined;
  const ask = () => {
    callOff?.();
    callOff = onceLaidOut(() => {
      const ground =
        getComputedStyle(layout).getPropertyValue('--color-background');
      tell(ground.trim());
    });
  };
  const watch = new MutationObserver(ask);
  watch.observe(layout, { attributes: true, attributeFilter: ON_LAYOUT });
  watch.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ON_ROOT,
  });
  ask();
  return () => {
    watch.disconnect();
    callOff?.();
  };
}
