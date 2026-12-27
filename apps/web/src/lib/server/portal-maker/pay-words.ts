/**
 * What a creator calls the ways to pay on an old page. PURE.
 *
 * Read as the checkout reads it, from the page as it was stored: an older page
 * keeps two of these words where today's builder has no place for them. Only
 * what visitors are shown comes across as such. All else is an old word.
 */
import type { OldPortalPage, PortalPayWords } from '@codex/shared-types';
import { PORTAL_PAY_WAY } from '@codex/validation';
import { findInviteSection } from '$lib/page-builder/offer-paths';

/** As long as today's builder lets the line of a way be. */
const LINE = 140;

const text = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const objectsIn = (value: unknown) =>
  Array.isArray(value) ? value.filter(isObject) : [];

export interface PayWordsRead {
  payWords: PortalPayWords;
  /** Theirs, and shown to nobody. */
  left: string[];
}

export function payWordsOf(old: OldPortalPage): PayWordsRead {
  const sections = objectsIn(old.sections) as unknown as typeof old.sections;
  const shown = findInviteSection(sections);
  const left: string[] = [];
  const ways = new Map<string, PortalPayWords['ways'][string]>();
  const seen = new Set<string>();
  const marked = new Set<string>();

  for (const entry of objectsIn(shown?.props?.offers)) {
    const id = text(entry.id);
    const who = text(entry.who);
    const words = {
      name: text(entry.name),
      line: text(entry.blurb),
      points: (Array.isArray(entry.bullets) ? entry.bullets : [])
        .map(text)
        .filter(Boolean),
    };
    // Of two for one way the checkout says the first, whatever it holds.
    if (!PORTAL_PAY_WAY.test(id) || seen.has(id)) {
      left.push(
        [words.name, who, words.line, ...words.points]
          .filter(Boolean)
          .join('\n')
      );
      continue;
    }
    seen.add(id);
    if (entry.best === true) marked.add(id);
    // It stood above the price, where there is no line now.
    const both = who && words.line ? `${sentence(who)} ${words.line}` : who;
    if (both && both.length <= LINE) words.line = both;
    else if (who) left.push(who);
    if (words.name || words.line || words.points.length > 0)
      ways.set(id, words);
  }
  // The same line of a section that nobody sees: today's builder drops it.
  for (const section of sections)
    if (section !== shown && ['invite', 'pricing'].includes(section.type))
      left.push(
        ...objectsIn(section.props?.offers).map(({ who }) => text(who))
      );

  const noted = sections.find(
    ({ type, enabled }) => type === 'invite' && enabled !== false
  );
  return {
    payWords: {
      ways: Object.fromEntries(ways),
      best: bestOf(marked, old.price),
      note: text(noted?.props?.priceNote),
    },
    left: left.filter(Boolean),
  };
}

const sentence = (words: string) =>
  /[.!?…:,;–—-]$/.test(words) ? words : `${words}.`;

/** Of several marked, the first the checkout lists; one that is off, only when no other is. */
function bestOf(
  marked: ReadonlySet<string>,
  { once, monthly, yearly, memberships }: OldPortalPage['price']
): string | null {
  const sold = [
    ...(once === null ? [] : ['purchase']),
    ...(monthly === null ? [] : ['subscription-monthly']),
    ...(yearly === null ? [] : ['subscription-annual']),
    ...memberships.map((id) => `tier:${id}`),
  ];
  return sold.find((id) => marked.has(id)) ?? [...marked][0] ?? null;
}
