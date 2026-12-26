/**
 * A read opens where they were in it, where its words are here as they come:
 * the page is taken there before it is drawn. Words that come later leave the
 * page alone, and the way there is a press. `data-far` on what holds the words
 * says how far it is, 0 to 1; without one it opens at its top.
 */
import { readTo } from '$lib/piece/reading';

/** Less than this is a look at it, and more than that is all of it. */
const FROM = 0.06;
const TO = 0.95;

export const opensAt = (far: number): number | undefined =>
  far > FROM && far < TO ? far : undefined;

/** Brings the page there: in one step, unless they pressed for it. */
export function toPlace(
  page: ParentNode | null | undefined,
  behavior: ScrollBehavior = 'instant'
): void {
  const held = page?.querySelector<HTMLElement>('[data-far]');
  const words = held?.querySelector('.dr-read');
  if (!held || !words) return;
  const box = words.getBoundingClientRect();
  const far = Number(held.dataset.far);
  scrollTo({
    top: scrollY + box.top + readTo(box, innerHeight, far),
    behavior,
  });
}
