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
import { wayBackOf } from '$lib/for-you/way-back';
import { portalsInOrder } from '$lib/for-you/yours';
import type { JourneyCardView } from '$lib/page-builder';
import {
  morePortals,
  nextPracticeOf,
  type PortalState,
  portalStateOf,
} from '$lib/portals/page';
import { found, wordsIn } from '../filter/find';

/** A portal of theirs. */
export type Mine = ForYouPortal;

/** Theirs, with what they did in it, and closed to them for now: only when that was said. */
export const isClosed = (card: Mine): boolean => wayBackOf(card) !== null;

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
  shut: 2,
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
  asked.who !== null || wordsIn(asked.words).length > 0;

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

const WHO_OF: Record<PortalState, Who | null> = {
  open: 'open',
  owned: 'open',
  buy: 'keep',
  member: 'member',
  shut: null,
};

/**
 * Whose it is to open: theirs is open to them, unless it has closed. A closed
 * one that nothing may be offered for (`$lib/for-you/way-back`) is under none:
 * To keep and With membership are both an offer.
 */
export function whoOpens(
  portal: JourneyCardView | Mine,
  access: ForYouAccess
): Who | null {
  if ('path' in portal) {
    const back = wayBackOf(portal);
    if (!back) return 'open';
    if (back.kind !== 'offer') return null;
  }
  return WHO_OF[portalStateOf(portal, access)];
}

/** The words of its own that a portal is found by; of theirs, its practices' too. */
function textsOf(portal: JourneyCardView | Mine): (string | null)[] {
  const stages = ('path' in portal ? portal.path?.stages : null) ?? [];
  return [
    portal.title,
    portal.kicker,
    portal.tagline,
    ...(portal.stageNames ?? []),
    ...stages.flatMap((stage) => [
      stage.name,
      ...stage.practices.map((practice) => practice.title),
    ]),
  ];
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
  const typed = wordsIn(words);
  return portals.filter(
    (portal) =>
      found(typed, textsOf(portal)) &&
      (!who || !access.ok || whoOpens(portal, access.value) === who)
  );
}

// ── How far ─────────────────────────────────────────────────────────────

/** How far they are in a portal's next practice on this device, for its rings: 0 to 1. */
export function nextAt(
  card: Mine,
  progress: readonly {
    contentId: string;
    positionSeconds: number;
    durationSeconds: number;
    completed?: boolean;
  }[]
): number {
  const next = card.path?.next?.contentId;
  const row = next ? progress.find((one) => one.contentId === next) : undefined;
  return row && !row.completed && row.durationSeconds > 0
    ? Math.min(0.99, row.positionSeconds / row.durationSeconds)
    : 0;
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
  const card = portalsInOrder(cards).find(
    (one) => one.path?.next && !isClosed(one)
  );
  if (!card) return null;
  const plays = card.path?.stages.some((stage) =>
    stage.practices.some((practice) => practice.contentId === playing)
  );
  return plays ? null : nextPracticeOf([card]);
}
