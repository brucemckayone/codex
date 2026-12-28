/**
 * What is true about joining a portal, said once for every drawn sales page.
 * A page chooses how these look and where they stand, never what they
 * promise. PURE.
 *
 * Each promise is what the app does (`next/portal-contract.md`, section 5): a
 * bought portal has no end date on its access; a plan or a membership ends
 * with the time paid for, and progress is the person's own; nothing is locked
 * or opens later.
 */
import { hours } from '../hours';
import type { DocPractice, PortalDocument, WayId } from './document';

export const STRIPE =
  'You pay on Stripe’s own page, and a receipt comes by email.';
/** There was never a way in. */
export const NOT_YET = 'It is not open yet.';
/** There was one: "yet" would be untrue. The checkout says the same (`drawn_co_closed`). */
export const OFF_SALE = 'Nobody new can join this just now.';
export const UNREAD = 'The price could not be read just now.';

const AFTER: Record<WayId, string> = {
  once: 'It stays open to you, with no end date.',
  month:
    'If you stop, it closes when the month you paid for ends. Your place is kept.',
  year: 'If you stop, it closes when the year you paid for ends. Your place is kept.',
  member:
    'If you leave, it closes when the time you paid for ends. Your place is kept.',
};

const NUMBERS = [
  'no',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
];
/** "three", then figures past twelve. */
export const word = (n: number): string => NUMBERS[n] ?? String(n);
export const cap = (text: string): string =>
  text.charAt(0).toUpperCase() + text.slice(1);
/** "three stages", held together on one line. */
export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${word(n)}\u00a0${n === 1 ? one : many}`;

const ORDINALS = [
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
  'eleventh',
  'twelfth',
];
/** Its place, from 0: "first", then "13th". */
export function ordinal(i: number): string {
  const n = i + 1;
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const end = teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return ORDINALS[i] ?? `${n}${end}`;
}

/** Hours and minutes, held together: "2 h 41 min". */
export const lasts = (min: number): string =>
  hours(min).replace(/ /g, '\u00a0');

/** "Recording, 9 min". */
export const kindOf = (practice: DocPractice): string =>
  practice.min ? `${practice.kind}, ${lasts(practice.min)}` : practice.kind;

/** "Two practices, 14 min". Null while nothing is in it: a stage is never called empty. */
export const holds = (stage: {
  practices: readonly DocPractice[];
  min: number | null;
}): string | null =>
  stage.practices.length
    ? `${cap(plural(stage.practices.length, 'practice'))}${stage.min ? `, ${lasts(stage.min)}` : ''}`
    : null;

/** How they open. With one there is no other to open as well. */
export const pace = ({ stages }: Pick<PortalDocument, 'stages'>): string =>
  `${stages.length > 1 ? 'Every stage opens at once. ' : ''}Go at your own pace.`;

/** "Three stages, four practices, 2 h 41 min". Null when there is no curriculum yet; only the stages while nothing is in them. */
export function sum({ totals }: PortalDocument): string | null {
  if (!totals.stages) return null;
  return [
    cap(plural(totals.stages, 'stage')),
    ...(totals.practices ? [plural(totals.practices, 'practice')] : []),
    ...(totals.min ? [lasts(totals.min)] : []),
  ].join(', ');
}

const JOIN = 'See how to join';
/** The main button, how a bar with little room says it, and the smaller line by it. Null when there is nothing to press: say {@link standing} instead. */
export function action(
  doc: PortalDocument
): { label: string; brief: string; second: string | null } | null {
  if (doc.offer.state === 'unread')
    return { label: JOIN, brief: JOIN, second: null };
  if (doc.offer.state !== 'open') return null;
  const [lead, ...others] = doc.offer.ways;
  const once = others.find((way) => way.id === 'once');
  return {
    label: `Begin ${others.length ? 'from' : 'for'} ${lead.short}`,
    // Beside the name of a stage there is little room.
    brief: others.length ? `From ${lead.short}` : `Begin for ${lead.short}`,
    second: once ? `or ${once.short} once` : null,
  };
}

/** What stands where the price would be, when nothing can be bought here. Null when it can. */
export function standing(
  doc: PortalDocument
): { head: string; text: string | null } | null {
  switch (doc.offer.state) {
    case 'open':
      return null;
    case 'closed':
      return { head: doc.offer.offSale ? OFF_SALE : NOT_YET, text: null };
    case 'unread':
      return {
        head: UNREAD,
        text: 'The portal is still here. The next page has its price.',
      };
    case 'paused':
      return { head: doc.offer.head, text: doc.offer.text };
  }
}

/**
 * What happens after paying, in order, for the way chosen. Before any stage is
 * written there is none to land in, and nothing that waits. (Never call an
 * export `then`: a module with one is taken for a promise by `import()`.)
 */
export function afterPaying(
  { stages }: Pick<PortalDocument, 'stages'>,
  way: WayId
): string[] {
  const first = stages.flatMap((stage) => stage.practices)[0];
  const inside =
    stages.length > 1
      ? 'You land inside, with every stage open.'
      : 'You land inside.';
  return [
    ...(stages.length ? [inside] : []),
    ...(first
      ? [
          `${first.title} is waiting.${first.min ? ` It takes ${lasts(first.min)}.` : ''}`,
        ]
      : []),
    AFTER[way],
  ];
}

/** For someone who is not sure: what is true, or null when there is nothing to say. */
export function unsure(doc: PortalDocument): string | null {
  if (doc.offer.state !== 'open') return null;
  const ways = new Set(doc.offer.ways.map((way) => way.id));
  return ways.has('once') && (ways.has('month') || ways.has('member'))
    ? 'You can start with a single month.'
    : null;
}
