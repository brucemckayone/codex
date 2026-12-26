/**
 * What moved is seen to move. The places of the things in it are read, the
 * change is made, and each thing that is still there comes from where it was.
 *
 * Read at the press and not in an effect before the redraw: that effect may run
 * once the page has changed already, and then nothing moves.
 *
 * It is only drawn: the page has its new shape at once, so a press, a key or
 * another move never waits for it. Only transforms are used, and only for what
 * is on the screen before or after.
 */
import { tick } from 'svelte';
import { reducedMotion } from '$lib/motion/view-transition';

const EASE = 'cubic-bezier(.2, .8, .2, 1)';
const MS = 340;

export interface GlideOptions {
  /** Which things move, of those with a `data-glide` name. */
  pick?: string;
  /** They change their size as well: a picture from its strip to its row. */
  sized?: string;
}

const boxesIn = (root: HTMLElement, pick: string) =>
  [...root.querySelectorAll<HTMLElement>(pick)].map(
    (el) => [el, el.getBoundingClientRect()] as const
  );

const onScreen = ({ top, bottom }: DOMRect) => bottom > 0 && top < innerHeight;

export async function glide(
  root: HTMLElement | undefined,
  change: () => void,
  { pick = '[data-glide]', sized }: GlideOptions = {}
): Promise<void> {
  if (!root || reducedMotion() || !root.animate) return change();
  const before = new Map(
    boxesIn(root, pick).map(([el, box]) => [el.dataset.glide, box])
  );
  change();
  await tick();
  for (const [el, now] of boxesIn(root, pick)) {
    const was = before.get(el.dataset.glide);
    if (!was || !(onScreen(was) || onScreen(now))) continue;
    const grows = !!sized && el.matches(sized) && now.width && now.height;
    const [x, y] = [was.left - now.left, was.top - now.top];
    const [w, h] = grows
      ? [was.width / now.width, was.height / now.height]
      : [1, 1];
    if (Math.abs(x) < 1 && Math.abs(y) < 1 && w === 1 && h === 1) continue;
    el.animate(
      [
        {
          transform: `translate(${x}px, ${y}px) scale(${w}, ${h})`,
          transformOrigin: '0 0',
        },
        { transform: 'none', transformOrigin: '0 0' },
      ],
      { duration: MS, easing: EASE }
    );
  }
}
