/**
 * What a visitor has chosen on Explore, and its address: today's own words
 * for it (`?type= ?category= ?sort= ?creator= ?featured= ?q=`). Links to them
 * are out in the world, and the page's title, its canonical address and its
 * sharing tags are made from them. How a piece is had and how long it is
 * (`?who= ?len=`) are the words those inside have (`./choose`).
 *
 * A visitor has no page for a kind or a topic: both are choices here. Pure.
 */
import type { Piece } from '$lib/kinds/filters';
import type { TopicPortal } from '$lib/topics/page';
import { found, wordsIn } from '../filter/find';
import { type Chosen, NOTHING, type Order, readChosen } from './choose';

export interface VisitorChosen extends Chosen {
  /** Words they typed. */
  q: string;
}

type People = readonly { id: string; username: string | null }[];

const SORT: Readonly<Partial<Record<Order, string>>> = {
  old: 'oldest',
  az: 'title',
  short: 'shortest',
};
const ORDER = new Map(
  Object.entries(SORT).map(([ord, sort]) => [sort, ord as Order])
);
const TYPES = ['video', 'audio', 'written'] as const;

/** From the address; anything it does not know reads as not chosen. */
export function readVisitor(
  params: URLSearchParams,
  people: People = []
): VisitorChosen {
  const { who, len } = readChosen(params);
  const creator = params.get('creator');
  return {
    ...NOTHING,
    who,
    len,
    kind: TYPES.find((type) => type === params.get('type')) ?? null,
    topic: params.get('category') || null,
    by:
      people.find(({ username }) => creator && username === creator)?.id ??
      null,
    pick: params.get('featured') === 'true',
    ord: ORDER.get(params.get('sort') ?? '') ?? 'new',
    q: params.get('q')?.trim() ?? '',
  };
}

/** A maker with no name for an address cannot be asked for by one. */
export function visitorAddress(
  chosen: Chosen & { q?: string },
  people: People = []
): string {
  const query = new URLSearchParams();
  if (chosen.kind) query.set('type', chosen.kind);
  if (chosen.topic) query.set('category', chosen.topic);
  if (chosen.who) query.set('who', chosen.who);
  if (chosen.len) query.set('len', chosen.len);
  const maker = people.find(({ id }) => id === chosen.by)?.username;
  if (maker) query.set('creator', maker);
  if (chosen.pick) query.set('featured', 'true');
  const sort = SORT[chosen.ord];
  if (sort) query.set('sort', sort);
  if (chosen.q) query.set('q', chosen.q);
  return query.size > 0 ? `/explore?${query}` : '/explore';
}

/** What a typed word is looked for in: the title, its line, its topics, its maker. */
export function saidOf(
  piece: Piece,
  about: Readonly<Record<string, string>>,
  topics: readonly { slug: string; name: string; leadIn?: string | null }[]
): (string | null | undefined)[] {
  const own = topics.filter(({ slug }) => piece.categorySlugs.includes(slug));
  return [
    piece.title,
    about[piece.id],
    piece.creator.name,
    ...own.flatMap(({ name, leadIn }) => [name, leadIn]),
  ];
}

/** Whether every word they typed begins a word of one of these. */
export const holds = (
  q: string,
  texts: readonly (string | null | undefined)[]
): boolean => found(wordsIn(q), texts);

/**
 * The portals that pass what is chosen. One is no kind of piece, gives no
 * length and no maker, so any of those leaves them all out.
 */
export function portalsFound(
  portals: readonly TopicPortal[],
  chosen: VisitorChosen
): TopicPortal[] {
  if (chosen.kind || chosen.len || chosen.by) return [];
  return portals.filter(
    (portal) =>
      (!chosen.topic || (portal.categorySlugs ?? []).includes(chosen.topic)) &&
      (!chosen.pick || portal.featured) &&
      (chosen.who !== 'member' ||
        (portal.includedInTierIds ?? []).length > 0) &&
      (chosen.who !== 'buy' || (portal.priceCents ?? 0) > 0) &&
      chosen.who !== 'open' &&
      holds(chosen.q, [
        portal.title,
        portal.tagline,
        portal.kicker,
        ...(portal.stageNames ?? []),
      ])
  );
}
