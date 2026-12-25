/**
 * What the drawn sales pages print of each section, by its fields: the
 * builder says from it what is not on a creator's page. Every drawn page reads
 * the one document (`document.ts`), so this is one list for all of them, and
 * `drawn-prints.test.ts` holds the two together.
 *
 * An empty list: the part is there, and not these words (the stages, the
 * totals, the film and the buttons come from the portal itself). A type that
 * is not named has no place there.
 *
 * Two are printed only where another is not: a guide's `body` without a
 * `quote`, and a hero's `eyebrow` without both a line and a problem.
 */
import type { SectionTypeId } from '$lib/page-builder/kit';

export const DRAWN_PRINTS: Partial<Record<SectionTypeId, readonly string[]>> = {
  hero: ['eyebrow', 'body'],
  problem: ['heading', 'body'],
  transformation: ['after'],
  instructor: ['name', 'role', 'quote', 'body'],
  testimonials: ['items'],
  faq: ['items'],
  // The name a creator gave to a way in. What it costs is the offer's.
  pricing: ['offers'],
  curriculum: [],
  inside: [],
  video: [],
  cta: [],
};
