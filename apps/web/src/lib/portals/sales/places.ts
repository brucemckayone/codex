/**
 * Where each thing a page shows stands in what the page was given. A list is
 * handed over whole, and its empty items are not shown: somebody has just
 * added one, or is not done with it. So the second one shown can be the third
 * that was written, and the portal maker, which writes into what is pressed
 * (`data-word`), has to be told which. PURE.
 */
import type { JourneyTestimonialView } from '@codex/shared-types';
import { faqDefinition } from '$lib/page-builder/kit/blocks/faq/definition';
import {
  type TestimonialItem,
  testimonialsDefinition,
} from '$lib/page-builder/kit/blocks/testimonials/definition';
import {
  type Testimonial,
  voices,
} from '$lib/page-builder/kit/blocks/testimonials/voices';

/**
 * For each one shown, its place in `given`. The two are in the same order, and
 * `read` reads one of `given` as `shown` was read: what it makes nothing of is
 * not shown. -1 for what is not in it, which names no place at all.
 */
export function placesIn(
  given: unknown,
  shown: readonly unknown[],
  read: (one: unknown) => unknown
): number[] {
  const all: readonly unknown[] = Array.isArray(given) ? given : [];
  let next = 0;
  return shown.map((one) => {
    const says = JSON.stringify(one);
    const at = all.findIndex(
      (item, i) => i >= next && JSON.stringify(read(item)) === says
    );
    if (at >= 0) next = at + 1;
    return at;
  });
}

type Given = Readonly<Record<string, unknown>> | undefined;

/** The places of a section's questions. `shown`: as its definition reads them. */
export const questionPlaces = (
  given: Given,
  shown: readonly unknown[]
): number[] =>
  placesIn(
    given?.items,
    shown,
    (one) => faqDefinition.coerce({ items: [one] }).items?.[0]
  );

/**
 * What people said, each with its place among all that was given: the course's
 * own first, in their order, and then the section's.
 */
export function placedVoices(
  live: readonly JourneyTestimonialView[],
  given: Given,
  shown: readonly TestimonialItem[] = []
): (Testimonial & { at: number })[] {
  const rows = [...live]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(({ id }) => `course-${id}`);
  const own = placesIn(
    given?.items,
    shown,
    (one) => testimonialsDefinition.coerce({ items: [one] }).items?.[0]
  );
  const places = new Map([
    ...rows.map((key, at): [string, number] => [key, at]),
    ...own.map((at, i): [string, number] => [
      `own-${i}`,
      at < 0 ? at : rows.length + at,
    ]),
  ]);
  return voices(live, shown).map((voice) => ({
    ...voice,
    at: places.get(voice.key) ?? -1,
  }));
}
