/**
 * What a visitor has chosen on Explore, and its address: today's own words
 * for it (`?type= ?category= ?sort= ?creator= ?featured= ?q=`). Links to them
 * are out in the world, and the page's title, its canonical address and its
 * sharing tags are made from them. How a piece is had and how long it is
 * (`?who= ?len=`) are the words those inside have (`./choose`).
 *
 * A visitor has no page for a kind or a topic: both are choices here. Pure.
 */
import { gateSearchQuery } from '@codex/validation/pure';
import { takesOf } from '$lib/for-you/takes';
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import type { Piece } from '$lib/kinds/filters';
import type { ExploreShelves } from '$lib/org-copy/views/explore';
import type { TopicPortal } from '$lib/topics/page';
import * as m from '$paraglide/messages';
import { found, wordsIn } from '../filter/find';
import { isQuiet, quietLast } from '../quiet';
import { howPiece, howPortal } from '../say';
import {
  type Chosen,
  inOrderOf,
  isList,
  NOTHING,
  type Order,
  readChosen,
  stays,
} from './choose';
import type { Door } from './doors';
import type { TopicWay } from './order';

export interface VisitorChosen extends Chosen {
  /** Words they typed. */
  q: string;
}

/** What a maker says of themselves, and where else they are. */
export interface MakerSays {
  bio: string | null;
  links: {
    to: 'website' | 'instagram' | 'youtube' | 'twitter';
    href: string;
  }[];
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
  const params = new URLSearchParams();
  if (chosen.kind) params.set('type', chosen.kind);
  if (chosen.topic) params.set('category', chosen.topic);
  if (chosen.who) params.set('who', chosen.who);
  if (chosen.len) params.set('len', chosen.len);
  const maker = people.find(({ id }) => id === chosen.by)?.username;
  if (maker) params.set('creator', maker);
  if (chosen.pick) params.set('featured', 'true');
  const sort = SORT[chosen.ord];
  if (sort) params.set('sort', sort);
  // The words are looked for here, among what the page holds. This route has
  // a server read that takes them too, for today's page, so one or two
  // letters never get into an address: the page sifts by those alone.
  const q = gateSearchQuery(chosen.q);
  if (q) params.set('q', q);
  return params.size > 0 ? `/explore?${params}` : '/explore';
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

/**
 * What would be open to them once they had joined: what "free" is counted by,
 * and what comes before the rest. What they have bought is theirs already.
 */
export const onceJoined = (
  access: ForYouRead<ForYouAccess>
): ForYouRead<ForYouAccess> =>
  access.ok
    ? { ok: true, value: { ...access.value, following: true } }
    : access;

/**
 * How a piece is had, for a visitor's card. A free read opens to anybody, and
 * so does a free film for somebody signed in; a stranger joins first, because
 * a stream is signed for a person. Not known, nothing is said.
 */
export function visitorHow(
  piece: Piece,
  access: ForYouRead<ForYouAccess>,
  signedIn: boolean
): string | null {
  if (!access.ok) return null;
  const { kind } = takesOf(piece, access.value);
  if (kind === 'bought') return m.drawn_explore_yours();
  if (kind !== 'open') return howPiece(piece, access);
  return signedIn || piece.contentType === 'written'
    ? m.drawn_explore_free()
    : m.drawn_how_join();
}

/** Every piece that was read. */
export const piecesIn = (kinds: ExploreShelves['kinds']): Piece[] =>
  Object.values(kinds).flatMap((read) => (read.ok ? read.pieces : []));

/** Those that pass everything chosen, the words among it. */
export function foundIn(
  shelves: ExploreShelves,
  about: Readonly<Record<string, string>>,
  chosen: VisitorChosen
): Piece[] {
  const topics = shelves.topics.ok ? shelves.topics.value : [];
  const passes = stays(chosen, { access: onceJoined(shelves.access), topics });
  return piecesIn(shelves.kinds).filter(
    (piece) => passes(piece) && holds(chosen.q, saidOf(piece, about, topics))
  );
}

/** Whether a list is asked for, and not the rows. */
export const asksList = (chosen: VisitorChosen): boolean =>
  isList(chosen) || chosen.q !== '';

/** The most each has: whole rows on a wide window. What is free has the way in at its end. */
const MOST = {
  fresh: 6,
  free: 23,
  video: 8,
  audio: 8,
  written: 10,
  topic: 4,
};

export interface VisitorRows {
  fresh: Piece[];
  free: Piece[];
  kinds: Record<Piece['contentType'], Piece[]>;
  topics: { way: TopicWay; pieces: Piece[] }[];
}

/** Every portal as a card, those that open to them first. All of them: a visitor has no page of portals but this. */
export function visitorDoors(
  portals: readonly TopicPortal[],
  access: ForYouRead<ForYouAccess>
): Door[] {
  const all = portals.map((portal) => ({
    portal,
    ...howPortal(portal, access, new Set()),
  }));
  return [
    ...all.filter(({ open }) => open),
    ...all.filter(({ open }) => !open),
  ].map(({ portal, words }) => ({ portal, mine: null, how: words }));
}

/**
 * The rows with nothing chosen. Each prefers what the rows before it have not
 * shown, so all of it gets its turn; the newest first among equals, and the
 * quiet five last in each.
 */
export function visitorRows(
  pieces: readonly Piece[],
  ways: readonly TopicWay[],
  isFree: (piece: Piece) => boolean
): VisitorRows {
  const newest = inOrderOf(pieces, 'new');
  const shown = new Map<string, number>();
  const row = (from: readonly Piece[], most: number): Piece[] => {
    const at = (piece: Piece) => shown.get(piece.id) ?? 0;
    const out = [...from]
      .sort((a, b) => Number(isQuiet(a)) - Number(isQuiet(b)) || at(a) - at(b))
      .slice(0, most);
    for (const piece of out) shown.set(piece.id, at(piece) + 1);
    return quietLast(out);
  };
  const of = (type: Piece['contentType']) =>
    row(
      newest.filter((piece) => piece.contentType === type),
      MOST[type]
    );
  return {
    fresh: row(newest, MOST.fresh),
    free: row(newest.filter(isFree), MOST.free),
    kinds: {
      video: of('video'),
      audio: of('audio'),
      written: of('written'),
    },
    topics: ways.map((way) => ({
      way,
      pieces: row(
        newest.filter((piece) => way.pieces.includes(piece)),
        MOST.topic
      ),
    })),
  };
}

/**
 * What today's title, canonical address and tags are made from, for this
 * address: they are the same for either look.
 */
export function headOf(
  shelves: ExploreShelves,
  about: Readonly<Record<string, string>>,
  params: URLSearchParams
) {
  const { people } = shelves;
  const chosen = readVisitor(params, people);
  const maker = people.find(({ id }) => id === chosen.by) ?? null;
  const type: Piece['contentType'] | '' = chosen.kind ?? '';
  const sort: 'newest' | 'oldest' | 'title' =
    chosen.ord === 'old' ? 'oldest' : chosen.ord === 'az' ? 'title' : 'newest';
  return {
    total: foundIn(shelves, about, chosen).length,
    creator: maker && {
      ...maker,
      bio: null,
      socialLinks: null,
      role: 'creator',
      contentCount: piecesIn(shelves.kinds).filter(
        (piece) => piece.creator.id === maker.id
      ).length,
    },
    filters: {
      q: chosen.q,
      type,
      sort,
      category: chosen.topic ?? '',
      creator: maker?.username ?? '',
      featured: chosen.pick,
      page: 1,
    },
  };
}
