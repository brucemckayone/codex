/**
 * A topic's own page (Codex-4mxee.6.2): its parts and their order, each
 * leaving out what a part above it shows; its portals; who makes it, and a
 * maker's tap narrowing Everything; the one next thing.
 */
import { describe, expect, it } from 'vitest';
import type { TopicItem } from '$lib/components/topic/topic-card.types';
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import { NO_FILTERS, type Piece } from '$lib/kinds/filters';
import {
  EVERYTHING_PAGE,
  everything,
  makersOf,
  nextThing,
  partsOf,
  portalsIn,
  readFacets,
  type TopicPortal,
} from './page';

const OPEN: ForYouRead<ForYouAccess> = {
  ok: true,
  value: { team: false, tierId: null, following: true, bought: [] },
};

let n = 0;
function piece(over: Partial<Piece> = {}): Piece {
  n += 1;
  return {
    id: `p${n}`,
    slug: `p${n}`,
    title: `Piece ${n}`,
    contentType: 'video',
    thumbnail: null,
    durationSeconds: 600 + n,
    publishedAt: new Date(Date.UTC(2026, 5, 1) - n * 86_400_000).toISOString(),
    featured: false,
    categorySlugs: ['ritual'],
    organizationSlug: 'alpha',
    creator: { id: 'ada', name: 'Ada' },
    isFree: true,
    includedInTierIds: [],
    ...over,
  };
}
const many = (count: number, over: Partial<Piece> = {}) =>
  Array.from({ length: count }, () => piece(over));

const RITUAL: TopicItem = {
  id: 't1',
  name: 'Ritual',
  slug: 'ritual',
  contentCount: 12,
};
const BREATH: TopicItem = {
  id: 't2',
  name: 'Breath',
  slug: 'breath',
  contentCount: 3,
};
const EMPTY: TopicItem = {
  id: 't3',
  name: 'Empty',
  slug: 'empty',
  contentCount: 0,
};

function portal(pageId: string, over: Partial<TopicPortal> = {}): TopicPortal {
  return {
    pageId,
    slug: pageId,
    title: pageId,
    kicker: null,
    tagline: null,
    courseId: `c-${pageId}`,
    courseSlug: pageId,
    priceCents: null,
    stageCount: 3,
    practiceCount: 9,
    featured: false,
    coverImageUrl: null,
    categorySlugs: ['ritual'],
    ...over,
  };
}

describe('a topic’s page: its parts, in their order', () => {
  it('runs top, portals, picked, new, makers, everything, other topics', () => {
    const pieces = [
      ...many(2, { featured: true }),
      ...many(10, { creator: { id: 'bo', name: 'Bo' } }),
    ];
    const parts = partsOf({
      topic: RITUAL,
      pieces,
      portals: [
        portal('a'),
        portal('b', { featured: true }),
        portal('c', { categorySlugs: ['breath'] }),
      ],
      people: [],
      topics: [RITUAL, BREATH, EMPTY],
      access: OPEN,
    });
    expect(parts.order).toEqual([
      'top',
      'portals',
      'picked',
      'new',
      'makers',
      'all',
      'others',
    ]);
    // The featured portal leads; a portal of another topic is not here.
    expect(parts.portals.lead?.pageId).toBe('b');
    expect(parts.portals.rest.map((p) => p.pageId)).toEqual(['a']);
    // Other topics: the rest that hold something.
    expect(parts.others.map((t) => t.slug)).toEqual(['breath']);
  });

  it('shows nothing twice: the next thing, then Picked, then New each leave out what is above', () => {
    const pieces = [...many(3, { featured: true }), ...many(9)];
    const parts = partsOf({
      topic: RITUAL,
      pieces,
      portals: [],
      people: [],
      topics: [RITUAL],
      access: OPEN,
    });
    const next = parts.next?.how === 'start' ? parts.next.piece.id : null;
    const seen = [
      next,
      ...parts.picked.map((p) => p.id),
      ...parts.fresh.map((p) => p.id),
    ];
    expect(new Set(seen).size).toBe(seen.length);
    expect(parts.fresh).toHaveLength(4);
  });

  it('a topic with no portals has no Go deeper; a small one has no New; one maker still has Who makes it', () => {
    const parts = partsOf({
      topic: RITUAL,
      pieces: many(3),
      portals: [portal('x', { categorySlugs: ['breath'] })],
      people: [],
      topics: [RITUAL],
      access: OPEN,
    });
    expect(parts.order).toEqual(['top', 'makers', 'all']);
    expect(parts.makers).toHaveLength(1);
  });

  it('an empty topic is still a page: its top and Everything', () => {
    const parts = partsOf({
      topic: RITUAL,
      pieces: [],
      portals: [],
      people: [],
      topics: [RITUAL, BREATH],
      access: OPEN,
    });
    expect(parts.order).toEqual(['top', 'all', 'others']);
    expect(parts.next).toBeNull();
  });
});

describe('Who makes it, and a maker’s tap', () => {
  const pieces = [
    ...many(3, { creator: { id: 'ada', name: 'Ada' } }),
    ...many(5, { creator: { id: 'bo', name: 'Bo' }, contentType: 'audio' }),
  ];

  it('lists the people behind its pieces, most first, with their faces where known', () => {
    const makers = makersOf(pieces, [
      {
        id: 'bo',
        name: 'Bo Lin',
        username: 'bo',
        avatarUrl: 'https://cdn/bo.webp',
      },
    ]);
    expect(makers.map((x) => [x.id, x.name, x.count])).toEqual([
      ['bo', 'Bo Lin', 5],
      ['ada', 'Ada', 3],
    ]);
    expect(makers[0].avatarUrl).toBe('https://cdn/bo.webp');
  });

  it('narrows Everything to their work, and the kind chips’ counts follow', () => {
    const all = everything(
      pieces,
      { kind: null, by: 'ada' },
      NO_FILTERS,
      OPEN,
      EVERYTHING_PAGE
    );
    expect(all.pieces.every((p) => p.creator.id === 'ada')).toBe(true);
    expect(all.pieces).toHaveLength(3);
    expect(all.kinds).toEqual([
      { kind: null, count: 3 },
      { kind: 'video', count: 3 },
      { kind: 'audio', count: 0 },
    ]);
  });

  it('pages twenty-four at a time', () => {
    const big = many(30);
    const first = everything(
      big,
      { kind: null, by: null },
      NO_FILTERS,
      OPEN,
      EVERYTHING_PAGE
    );
    expect(first.shown).toHaveLength(24);
    expect(first.left).toBe(6);
    // One kind: no kind chips to choose between.
    expect(first.kinds).toEqual([]);
  });

  it('reads its facets from the address, anything else as off', () => {
    expect(readFacets(new URLSearchParams('kind=audio&by=ada'))).toEqual({
      kind: 'audio',
      by: 'ada',
    });
    expect(readFacets(new URLSearchParams('kind=podcast'))).toEqual({
      kind: null,
      by: null,
    });
  });
});

describe('the one next thing', () => {
  it('starts with its shortest piece open to you', () => {
    const short = piece({ durationSeconds: 60 });
    const next = nextThing(
      [
        ...many(2),
        short,
        piece({
          isFree: false,
          isPurchasable: true,
          priceCents: 500,
          durationSeconds: 10,
        }),
      ],
      OPEN
    );
    expect(next).toEqual({ how: 'start', piece: short });
  });

  it('with nothing open, says what opens it: a membership, else its cheapest piece', () => {
    const members = many(2, {
      isFree: false,
      isTierGated: true,
      includedInTierIds: ['circle'],
    });
    expect(nextThing(members, OPEN)).toEqual({
      how: 'member',
      count: 2,
      all: true,
    });
    const cheap = piece({
      isFree: false,
      isPurchasable: true,
      priceCents: 300,
    });
    const dear = piece({ isFree: false, isPurchasable: true, priceCents: 900 });
    expect(nextThing([dear, cheap], OPEN)).toEqual({
      how: 'buy',
      piece: cheap,
    });
  });

  it('never guesses with the access unread', () => {
    expect(nextThing(many(2), { ok: false })).toBeNull();
  });
});

describe('its portals', () => {
  it('are those filed under it; with none featured, the first leads', () => {
    const { lead, rest } = portalsIn(
      [portal('a'), portal('b'), portal('c', { categorySlugs: [] })],
      'ritual'
    );
    expect(lead?.pageId).toBe('a');
    expect(rest.map((p) => p.pageId)).toEqual(['b']);
    expect(
      portalsIn([portal('a', { categorySlugs: undefined })], 'ritual').lead
    ).toBeNull();
  });

  // Prototype H's Go deeper is the portal you are in (Codex-4mxee.6).
  it('the one you are in leads, ahead of the featured one', () => {
    const { lead } = portalsIn(
      [portal('a', { featured: true }), portal('b')],
      'ritual',
      new Set(['b'])
    );
    expect(lead?.pageId).toBe('b');
  });
});

// Prototype H's top band: Carry on, the piece under way here (Codex-4mxee.6).
describe('the top’s Carry on and Go deeper’s "You are in it"', () => {
  const under = (id: string) =>
    ({ id, title: id, slug: id, contentType: 'audio', duration: 600 }) as never;

  it('carries on the piece under way in this topic, and names the next', () => {
    const parts = partsOf({
      topic: RITUAL,
      pieces: [piece()],
      portals: [],
      people: [],
      topics: [RITUAL],
      access: OPEN,
      underWay: { ok: true, value: [under('u1'), under('u2')] },
    });
    expect(parts.next).toMatchObject({
      how: 'carry',
      item: { id: 'u1' },
      also: { id: 'u2' },
    });
  });

  it('with nothing under way, or the list unread, the next thing as before', () => {
    for (const underWay of [
      { ok: true as const, value: [] },
      { ok: false as const },
    ]) {
      const parts = partsOf({
        topic: RITUAL,
        pieces: [piece()],
        portals: [],
        people: [],
        topics: [RITUAL],
        access: OPEN,
        underWay,
      });
      expect(parts.next?.how).toBe('start');
    }
  });

  // The owner, 2026-12-17: "Stream it too". On a first page the rows are on
  // their way: Carry on keeps its box from the ids of what is under way here,
  // and the parts below leave those pieces out already, so nothing moves
  // when the rows land.
  it('while the rows are on their way: Carry on’s box from their ids, those pieces left out below', () => {
    const featured = piece({ featured: true });
    const other = piece({ featured: true });
    const waiting = partsOf({
      topic: RITUAL,
      pieces: [featured, other],
      portals: [],
      people: [],
      topics: [RITUAL],
      access: OPEN,
      underWayIds: [featured.id, 'not-listed'],
    });
    expect(waiting.next).toEqual({ how: 'waiting', pieces: [featured, null] });
    expect(waiting.picked.map((p) => p.id)).toEqual([other.id]);
    const landed = partsOf({
      topic: RITUAL,
      pieces: [featured, other],
      portals: [],
      people: [],
      topics: [RITUAL],
      access: OPEN,
      underWay: { ok: true, value: [under(featured.id), under('not-listed')] },
      underWayIds: [featured.id, 'not-listed'],
    });
    expect(landed.next).toMatchObject({
      how: 'carry',
      item: { id: featured.id },
    });
    expect(landed.picked).toEqual(waiting.picked);
  });

  it('nothing under way here: the next thing as before, while they are on their way too', () => {
    const parts = partsOf({
      topic: RITUAL,
      pieces: [piece()],
      portals: [],
      people: [],
      topics: [RITUAL],
      access: OPEN,
      underWayIds: [],
    });
    expect(parts.next?.how).toBe('start');
  });

  it('says how far you are in the portal that leads, when you are in it', () => {
    const parts = partsOf({
      topic: RITUAL,
      pieces: [piece()],
      portals: [portal('a', { featured: true }), portal('b')],
      people: [],
      topics: [RITUAL],
      access: OPEN,
      yours: {
        ok: true,
        value: [
          { pageId: 'b', completedPractices: 2, totalPractices: 4 } as never,
        ],
      },
    });
    expect(parts.portals.lead?.pageId).toBe('b');
    expect(parts.yourLead).toMatchObject({
      completedPractices: 2,
      totalPractices: 4,
    });
  });
});
