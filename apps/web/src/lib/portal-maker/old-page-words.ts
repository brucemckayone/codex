/**
 * A portal that was made in today's builder, as it is published from the maker
 * for the first time: what its visitors stop seeing, and every word of its old
 * page that has no place here.
 */
import type { PortalDoc } from '@codex/shared-types';
import * as m from '$paraglide/messages';
import { partName } from './page-list';

/** The builder's kinds of section, by the parts of the maker. */
const PART: Record<string, string> = {
  hero: 'start',
  problem: 'why',
  transformation: 'after',
  benefits: 'feel',
  preview: 'reel',
  instructor: 'guide',
  testimonials: 'voices',
  faq: 'faq',
  pricing: 'price',
};
/** As the maker's page has them, one under another. */
const ORDER = [
  'hero',
  'problem',
  'transformation',
  'curriculum',
  'benefits',
  'preview',
  'instructor',
  'testimonials',
  'faq',
  'pricing',
];

export function oldPartName(kind: string): string {
  if (kind === 'button') return m.portal_maker_old_buttons();
  if (kind === 'curriculum') return m.portal_maker_old_stages();
  return partName(PART[kind] ?? '') || m.portal_maker_old_elsewhere();
}

export interface OldPart {
  name: string;
  /** In the order of the old page. */
  words: { text: string; title: boolean }[];
}

/** Every word that has no place in the maker, by the part it stood in. */
export function oldWordsBy({
  oldWords,
}: Pick<PortalDoc, 'oldWords'>): OldPart[] {
  const parts = new Map<string, OldPart>();
  for (const { part, text, title } of oldWords) {
    const name = oldPartName(part);
    const held = parts.get(name) ?? { name, words: [] };
    held.words.push({ text, title });
    parts.set(name, held);
  }
  return [...parts.values()];
}

/** What visitors stop seeing with the first publish from here. */
export interface FirstTime {
  /** The creator's own titles over parts, and the part each stood over. */
  titles: { title: string; part: string }[];
  /** The parts in the order they will be in; null when it was that already. */
  order: string[] | null;
  /** What its cards and its members read, when that becomes its line. */
  line: { was: string; now: string } | null;
}

/**
 * Beside the page: an old one kept a longer text for its cards and for people
 * inside, where they read the portal's line from now on.
 */
export const lineBeside = (
  was: string | null,
  now: string
): FirstTime['line'] =>
  was?.trim() && was.trim() !== now.trim()
    ? { was: was.trim(), now: now.trim() }
    : null;

/**
 * `today`: visitors have today's page. A drawn page shows none of those titles
 * and has its own order already, so there nothing goes.
 */
export function firstTimeOf(
  live: Pick<PortalDoc, 'oldWords'>,
  oldParts: readonly string[] | null,
  today: boolean
): Omit<FirstTime, 'line'> {
  if (!today) return { titles: [], order: null };
  const kinds = [...new Set(oldParts ?? [])].filter((k) => ORDER.includes(k));
  const sorted = [...kinds].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  const moves = kinds.some((kind, i) => kind !== sorted[i]);
  return {
    titles: live.oldWords.flatMap(({ title, text, part }) =>
      title && kinds.includes(part)
        ? [{ title: text, part: oldPartName(part) }]
        : []
    ),
    order: moves ? sorted.map(oldPartName) : null,
  };
}
