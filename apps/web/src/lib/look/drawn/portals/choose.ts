/**
 * What the Portals page shows, and in what order: plain functions over the
 * same data today's page draws (`$lib/portals/page` decides what opens a
 * portal; this only sorts it into the page's parts).
 */
import type {
  ForYouAccess,
  ForYouPortal,
  ForYouRead,
} from '$lib/for-you/types';
import { portalsInOrder } from '$lib/for-you/yours';
import type { JourneyCardView } from '$lib/page-builder';
import {
  morePortals,
  nextPracticeOf,
  type PortalState,
  portalStateOf,
} from '$lib/portals/page';

/**
 * A portal of theirs. `open` says whether they may go in now: false when what
 * let them in has ended. Absent, it was not said, and nothing is claimed.
 */
export type Mine = ForYouPortal & { open?: boolean };

/** Theirs, with what they did in it, and closed to them for now. */
export const isClosed = (card: Mine): boolean =>
  card.open === false || card.noPath === 'closed';

/** Every practice done. One added since makes it one to walk again. */
const isOver = (card: Mine): boolean =>
  card.status === 'completed' && !card.path?.next;

/**
 * Theirs, in two: the slider's, and the finished ones under it. The ones to
 * walk come first, then the ones closed to them. With nothing left to walk,
 * the one they finished last has the slider's place.
 */
export function theirs(cards: readonly Mine[]): {
  deck: Mine[];
  finished: Mine[];
} {
  const all = portalsInOrder(cards);
  const walking = all.filter((card) => !isOver(card));
  const deck = [
    ...walking.filter((card) => !isClosed(card)),
    ...walking.filter(isClosed),
  ];
  const finished = all.filter(isOver);
  return deck.length > 0
    ? { deck, finished }
    : { deck: finished.slice(0, 1), finished: finished.slice(1) };
}

const FIRST: Record<PortalState, number> = {
  owned: 0,
  open: 1,
  member: 2,
  buy: 2,
};

/**
 * The ones they are not in: what they have bought and never opened first, then
 * what is open to them, then the rest in the space's own order.
 */
export function toGoInto(
  portals: readonly JourneyCardView[],
  yours: ReadonlySet<string>,
  access: ForYouRead<ForYouAccess>
): JourneyCardView[] {
  const rest = morePortals(portals, yours);
  if (!access.ok) return rest;
  const rank = (portal: JourneyCardView) =>
    FIRST[portalStateOf(portal, access.value)];
  return rest.sort((a, b) => rank(a) - rank(b));
}

/** Up to five have a place each. Of more, three, and the rest are smaller. */
export function places<T>(portals: readonly T[]): { big: T[]; small: T[] } {
  const n = portals.length > 5 ? 3 : 5;
  return { big: portals.slice(0, n), small: portals.slice(n) };
}

// ── Eight or more: a field, and who can open it ─────────────────────────

/** From so many portals on, the page can be searched. */
export const ENOUGH = 8;

export const WHO = ['open', 'keep', 'member'] as const;
export type Who = (typeof WHO)[number];

export interface Asked {
  words: string;
  who: Who | null;
}
export const NOTHING_ASKED: Asked = { words: '', who: null };

export const isAsking = (asked: Asked): boolean =>
  asked.who !== null || wordsOf(asked.words).length > 0;

export function askedOf(params: URLSearchParams): Asked {
  const who = params.get('who');
  return {
    words: params.get('q') ?? '',
    who: WHO.find((one) => one === who) ?? null,
  };
}

/** The page's address with that asked of it. */
export function askedHref({ words, who }: Asked): string {
  const params = new URLSearchParams();
  if (words.trim()) params.set('q', words.trim());
  if (who) params.set('who', who);
  return params.size > 0 ? `/portals?${params}` : '/portals';
}

const WHO_OF: Record<PortalState, Who> = {
  open: 'open',
  owned: 'open',
  buy: 'keep',
  member: 'member',
};

/** Whose it is to open: theirs is open to them, unless it has closed. */
export function whoOpens(
  portal: JourneyCardView | Mine,
  access: ForYouAccess
): Who {
  if ('path' in portal && !isClosed(portal)) return 'open';
  return WHO_OF[portalStateOf(portal, access)];
}

/** Words as they are compared: no accents, no capitals, no stops. */
const wordsOf = (text: string): string[] =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? [];

/** Every word asked for begins a word of the portal's own. */
function hasWords(portal: JourneyCardView | Mine, asked: string[]): boolean {
  const path = 'path' in portal ? portal.path : null;
  const has = wordsOf(
    [
      portal.title,
      portal.kicker,
      portal.tagline,
      ...(portal.stageNames ?? []),
      ...(path?.stages.flatMap((stage) => [
        stage.name,
        ...stage.practices.map((practice) => practice.title),
      ]) ?? []),
    ].join(' ')
  );
  return asked.every((word) => has.some((one) => one.startsWith(word)));
}

/**
 * The portals that are asked for. Who can open them was not read: nobody is
 * told that there is none, so that choice is passed over.
 */
export function asked<T extends JourneyCardView | Mine>(
  portals: readonly T[],
  { words, who }: Asked,
  access: ForYouRead<ForYouAccess>
): T[] {
  const list = wordsOf(words);
  return portals.filter(
    (portal) =>
      hasWords(portal, list) &&
      (!who || !access.ok || whoOpens(portal, access.value) === who)
  );
}

// ── The bar ─────────────────────────────────────────────────────────────

/**
 * One tap to the next practice, as today's page has it; not while something
 * of that portal is what plays.
 */
export function nextUp(
  cards: readonly Mine[],
  playing: string | null
): { title: string; href: string } | null {
  const card = portalsInOrder(cards).find((one) => one.path?.next);
  if (!card) return null;
  const plays = card.path?.stages.some((stage) =>
    stage.practices.some((practice) => practice.contentId === playing)
  );
  return plays ? null : nextPracticeOf([card]);
}
