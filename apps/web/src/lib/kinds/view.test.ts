/**
 * Watch, Listen and Read (Codex-4mxee.6.1): shelves by topic, twelve at
 * most, See all as a grid twenty-four at a time; counts that follow the
 * filters; Open to me; one grid under six pieces.
 */
import { describe, expect, it } from 'vitest';
import type { TopicItem } from '$lib/components/topic/topic-card.types';
import type { ForYouAccess } from '$lib/for-you/types';
import {
  type FilterContext,
  lenChoices,
  NO_FILTERS,
  openToggle,
  type Piece,
  pieceLength,
  pieceOf,
  readFilters,
  refine,
  whoChoices,
} from './filters';
import {
  GRID_PAGE,
  layoutOf,
  SHELF_CAP,
  shelfCards,
  topicCounts,
} from './view';

const FOLLOWER: ForYouAccess = {
  team: false,
  tierId: null,
  following: true,
  bought: [],
};
const ctx = (access: ForYouAccess = FOLLOWER): FilterContext => ({
  access: { ok: true, value: access },
  split: 'video',
});

let n = 0;
function piece(over: Partial<Piece> = {}): Piece {
  n += 1;
  return {
    id: `p${n}`,
    slug: `p${n}`,
    title: `Piece ${n}`,
    contentType: 'video',
    thumbnail: null,
    durationSeconds: 15 * 60,
    publishedAt: new Date(Date.UTC(2026, 0, 1) + n * 86_400_000).toISOString(),
    featured: false,
    categorySlugs: [],
    organizationSlug: 'alpha',
    creator: { id: 'c1', name: 'Ada' },
    isFree: true,
    includedInTierIds: [],
    ...over,
  };
}
const many = (count: number, over: Partial<Piece> = {}) =>
  Array.from({ length: count }, () => piece(over));

const topic = (slug: string): TopicItem => ({ id: slug, name: slug, slug });
const RITUAL = topic('ritual');
const BREATH = topic('breath');
const EMPTY = topic('empty');

describe('the kind views: shelves by topic', () => {
  it('draws a shelf per topic in the curator’s order, then what no topic holds', () => {
    const pieces = [
      ...many(4, { categorySlugs: ['breath'] }),
      ...many(3, { categorySlugs: ['ritual'] }),
      ...many(2),
    ];
    const layout = layoutOf({
      pieces,
      topics: [RITUAL, BREATH, EMPTY],
      filters: NO_FILTERS,
      ctx: ctx(),
      active: null,
      show: GRID_PAGE,
    });
    expect(layout.mode).toBe('shelves');
    if (layout.mode !== 'shelves') return;
    expect(layout.shelves.map((s) => s.topic.slug)).toEqual([
      'ritual',
      'breath',
    ]);
    expect(layout.loose).toHaveLength(2);
  });

  it('holds twelve on a shelf; See all opens the topic as a grid of twenty-four, then twenty-four more', () => {
    const pieces = [
      ...many(30, { categorySlugs: ['ritual'] }),
      ...many(6, { categorySlugs: ['breath'] }),
    ];
    const base = {
      pieces,
      topics: [RITUAL, BREATH],
      filters: NO_FILTERS,
      ctx: ctx(),
      show: GRID_PAGE,
    };

    const shelves = layoutOf({ ...base, active: null });
    if (shelves.mode !== 'shelves') throw new Error('expected shelves');
    expect(shelves.shelves[0].pieces).toHaveLength(30);
    expect(shelfCards(shelves.shelves[0].pieces)).toHaveLength(SHELF_CAP);

    const grid = layoutOf({ ...base, active: 'ritual' });
    if (grid.mode !== 'grid') throw new Error('expected a grid');
    expect(grid.shown).toHaveLength(24);
    expect(grid.left).toBe(6);
    expect(grid.back).toBe(true);

    const more = layoutOf({ ...base, active: 'ritual', show: GRID_PAGE * 2 });
    if (more.mode !== 'grid') throw new Error('expected a grid');
    expect(more.shown).toHaveLength(30);
    expect(more.left).toBe(0);
  });

  it('is one grid under six pieces, with nothing to filter', () => {
    const layout = layoutOf({
      pieces: many(5, { categorySlugs: ['ritual'] }),
      topics: [RITUAL, BREATH],
      filters: { ...NO_FILTERS, len: 'long' },
      ctx: ctx(),
      active: null,
      show: GRID_PAGE,
    });
    expect(layout.mode).toBe('few');
    if (layout.mode === 'few') expect(layout.pieces).toHaveLength(5);
  });

  it('is empty only when the kind has nothing', () => {
    expect(
      layoutOf({
        pieces: [],
        topics: [RITUAL],
        filters: NO_FILTERS,
        ctx: ctx(),
        active: null,
        show: 24,
      }).mode
    ).toBe('empty');
  });

  it('opens a kind in one topic as that topic, with no way back', () => {
    const layout = layoutOf({
      pieces: many(8, { categorySlugs: ['ritual'] }),
      topics: [RITUAL, BREATH],
      filters: NO_FILTERS,
      ctx: ctx(),
      active: null,
      show: GRID_PAGE,
    });
    expect(layout.mode).toBe('grid');
    if (layout.mode === 'grid') {
      expect(layout.topic?.slug).toBe('ritual');
      expect(layout.back).toBe(false);
    }
  });

  it('with no topic filed, is every piece as one grid', () => {
    const layout = layoutOf({
      pieces: many(9),
      topics: [RITUAL],
      filters: NO_FILTERS,
      ctx: ctx(),
      active: null,
      show: GRID_PAGE,
    });
    expect(layout.mode).toBe('grid');
    if (layout.mode === 'grid') expect(layout.topic).toBeNull();
  });
});

describe('the kind views: counts follow the filters', () => {
  const pieces = [
    ...many(3, { categorySlugs: ['ritual'], durationSeconds: 5 * 60 }),
    ...many(4, { categorySlugs: ['ritual'], durationSeconds: 45 * 60 }),
    ...many(2, { categorySlugs: ['breath'], durationSeconds: 5 * 60 }),
  ];

  it('the topics’ counts are what the filters leave in each, of what it holds', () => {
    const counts = topicCounts(
      pieces,
      [RITUAL, BREATH],
      { ...NO_FILTERS, len: 'short' },
      ctx()
    );
    expect(counts.map((c) => [c.topic.slug, c.n, c.of])).toEqual([
      ['ritual', 3, 7],
      ['breath', 2, 2],
    ]);
  });

  it('a length’s count is what choosing it would leave', () => {
    const choices = lenChoices(pieces, NO_FILTERS, ctx());
    expect(choices).toEqual([
      { value: 'short', count: 5 },
      { value: 'mid', count: 0 },
      { value: 'long', count: 4 },
    ]);
  });

  it('a shelf the filters empty is not drawn; every filter on with no result leaves none', () => {
    const layout = layoutOf({
      pieces,
      topics: [RITUAL, BREATH],
      filters: { ...NO_FILTERS, len: 'mid' },
      ctx: ctx(),
      active: null,
      show: GRID_PAGE,
    });
    if (layout.mode !== 'shelves') throw new Error('expected shelves');
    expect(layout.shelves).toHaveLength(0);
    expect(layout.loose).toHaveLength(0);
  });

  it('has no Length where no piece has one (an article)', () => {
    expect(
      lenChoices(many(3, { durationSeconds: null }), NO_FILTERS, ctx())
    ).toEqual([]);
  });

  it('Shortest orders a list by its length', () => {
    const list = refine(pieces, { ...NO_FILTERS, ord: 'short' }, ctx());
    expect(list[0].durationSeconds).toBe(5 * 60);
    expect(list.at(-1)?.durationSeconds).toBe(45 * 60);
  });
});

describe('the kind views: Open to me', () => {
  const free = many(2, { isFree: true });
  const members = many(3, {
    isFree: false,
    isTierGated: true,
    includedInTierIds: ['circle'],
  });
  const forSale = many(1, {
    isFree: false,
    isPurchasable: true,
    priceCents: 900,
  });
  const bought = piece({ isFree: false, isPurchasable: true, priceCents: 500 });
  const all = [...free, ...members, ...forSale, bought];
  const access: ForYouAccess = { ...FOLLOWER, bought: [bought.id] };

  it('keeps only what this person can play: free, on their plan, or bought', () => {
    const open = refine(all, { ...NO_FILTERS, who: 'open' }, ctx(access));
    expect(open.map((p) => p.id).sort()).toEqual(
      [...free.map((p) => p.id), bought.id].sort()
    );
  });

  it('a member’s plan opens its pieces', () => {
    const member = { ...access, tierId: 'circle' };
    const open = refine(all, { ...NO_FILTERS, who: 'open' }, ctx(member));
    expect(open).toHaveLength(6);
  });

  it('is offered with its count where something is not open, and Who can play it lists what is there', () => {
    expect(openToggle(all, NO_FILTERS, ctx(access))).toEqual({
      value: 'open',
      count: 3,
    });
    expect(
      whoChoices(all, NO_FILTERS, ctx(access)).map((c) => [c.value, c.count])
    ).toEqual([
      ['open', 3],
      ['member', 3],
      ['buy', 1],
    ]);
  });

  it('is not offered when everything is open, nor with the access unread', () => {
    expect(openToggle(free, NO_FILTERS, ctx(access))).toBeNull();
    const unread: FilterContext = { access: { ok: false }, split: 'video' };
    expect(openToggle(all, NO_FILTERS, unread)).toBeNull();
    expect(whoChoices(all, NO_FILTERS, unread)).toEqual([]);
    // And the filter is not applied: a card never guesses.
    expect(refine(all, { ...NO_FILTERS, who: 'open' }, unread)).toHaveLength(
      all.length
    );
  });
});

describe('the address and the row', () => {
  it('reads the filters from the address, anything else as off', () => {
    expect(
      readFilters(new URLSearchParams('who=open&len=long&ord=old'))
    ).toEqual({
      who: 'open',
      len: 'long',
      ord: 'old',
    });
    expect(readFilters(new URLSearchParams('who=all&len=7&ord=x'))).toEqual(
      NO_FILTERS
    );
  });

  it('keeps of a public-list row only what the page reads', () => {
    const kept = pieceOf({
      id: 'x',
      slug: 'x',
      title: 'X',
      contentType: 'audio',
      thumbnailUrl: null,
      mediaItem: { durationSeconds: 120, thumbnailUrl: 'https://cdn/x.webp' },
      publishedAt: '2026-01-02T00:00:00.000Z',
      categorySlugs: ['ritual'],
      organization: { slug: 'alpha' },
      creator: { id: 'c', name: 'Ada' },
      isFree: true,
    });
    expect(kept).toMatchObject({
      thumbnail: 'https://cdn/x.webp',
      durationSeconds: 120,
      categorySlugs: ['ritual'],
      organizationSlug: 'alpha',
      featured: false,
    });
    expect(Object.keys(kept)).not.toContain('description');
  });

  // An article has no media; its length is its reading time, which the list
  // read carries (Codex-4mxee.5): so its card says "9 min read", and Length
  // and Shortest count it, from the one read.
  it('takes an article’s length from its reading time', () => {
    const article = pieceOf({
      id: 'a',
      title: 'A',
      contentType: 'written',
      mediaItem: null,
      readingSeconds: 540,
    });
    expect(article.durationSeconds).toBe(540);
    expect(pieceLength({ mediaItem: null, readingSeconds: null })).toBeNull();
    expect(
      pieceLength({
        mediaItem: { durationSeconds: 120 },
        readingSeconds: 540,
      })
    ).toBe(120);
  });
});

// The lead's step 5 (2026-12-17): pieces published at one instant come out in
// id order, as the public list's (publishedAt, then id). The seed publishes
// 11 of the show org's 29 pieces at one instant.
describe('a tie on the date breaks by id, as the public list does', () => {
  const AT = '2026-09-19T10:50:07.000Z';
  const ids = [
    'e9',
    '0b',
    'c4',
    '7a',
    '3f',
    'a1',
    '5d',
    'f2',
    '18',
    '96',
    'b7',
  ].map((head) => `${head}000000-0000-4000-8000-000000000000`);
  const tied = [
    piece({ id: 'older', publishedAt: '2026-09-01T00:00:00.000Z' }),
    ...ids.map((id) => piece({ id, publishedAt: AT })),
    piece({ id: 'newer', publishedAt: '2026-10-01T00:00:00.000Z' }),
  ];
  const order = (ord: 'new' | 'old') =>
    refine(tied, { ...NO_FILTERS, ord }, ctx()).map((p) => p.id);

  it('newest: the newest first, the tied ones by id', () => {
    expect(order('new')).toEqual(['newer', ...[...ids].sort(), 'older']);
  });

  it('oldest: the oldest first, the tied ones by id too', () => {
    expect(order('old')).toEqual(['older', ...[...ids].sort(), 'newer']);
  });
});
