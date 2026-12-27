import { describe, expect, it } from 'vitest';
import type { ForYouAccess, ForYouPiece } from '$lib/for-you/types';
import type { JourneyCardView } from '$lib/page-builder';
import { beginWith, gatesOf, pickedPieces } from './foryou';

const piece = (id: string, more: Partial<ForYouPiece> = {}): ForYouPiece => ({
  id,
  slug: id,
  title: id,
  description: null,
  contentType: 'video',
  thumbnailUrl: null,
  mediaItem: null,
  readingSeconds: null,
  publishedAt: null,
  featured: false,
  organization: null,
  creator: { id: 'c', name: null },
  isFree: true,
  isPurchasable: false,
  priceCents: null,
  isTierGated: false,
  isFollowerGated: false,
  isTeamOnly: false,
  includedInTierIds: null,
  ...more,
});
const forSale = { isFree: false, isPurchasable: true, priceCents: 999 };
const portal = (pageId: string): JourneyCardView => ({
  pageId,
  slug: pageId,
  title: pageId,
  kicker: null,
  tagline: null,
  courseId: `course-${pageId}`,
  courseSlug: pageId,
  priceCents: null,
  stageCount: 3,
  practiceCount: 4,
  featured: false,
  coverImageUrl: null,
});
const ids = (list: readonly { id: string }[]) => list.map((p) => p.id);

const NOBODY: ForYouAccess = {
  team: false,
  tierId: null,
  following: false,
  bought: [],
};
const read = (value: ForYouAccess) => ({ ok: true as const, value });

describe('something to begin with', () => {
  it('is one of each kind, the newest of each, before a second of any', () => {
    const newest = [
      piece('film-1'),
      piece('film-2'),
      piece('film-3'),
      piece('sound', { contentType: 'audio' }),
      piece('read', { contentType: 'written' }),
    ];
    expect(ids(beginWith(newest, read(NOBODY), new Set()))).toEqual([
      'film-1',
      'sound',
      'read',
    ]);
  });

  it('is topped up with the newest when there is only one kind', () => {
    const films = ['a', 'b', 'c', 'd'].map((id) => piece(id));
    expect(ids(beginWith(films, read(NOBODY), new Set()))).toEqual([
      'a',
      'b',
      'c',
    ]);
  });

  it('is only what they can open, and never what they have finished', () => {
    const newest = [piece('paid', forSale), piece('done'), piece('open')];
    expect(ids(beginWith(newest, read(NOBODY), new Set(['done'])))).toEqual([
      'open',
    ]);
    const bought = read({ ...NOBODY, bought: ['paid'] });
    expect(ids(beginWith(newest, bought, new Set(['done'])))).toEqual([
      'paid',
      'open',
    ]);
  });

  it('is only what is free to everyone when what they hold was not read', () => {
    const newest = [
      piece('paid', forSale),
      piece('followers', { isFree: false, isFollowerGated: true }),
      piece('open'),
    ];
    expect(ids(beginWith(newest, { ok: false }, new Set()))).toEqual(['open']);
  });

  it('is nothing in an empty library', () => {
    expect(beginWith([], read(NOBODY), new Set())).toEqual([]);
  });

  it('never leads with a picture that must stay small', () => {
    const newest = [piece('held'), piece('open')];
    expect(ids(beginWith(newest, read(NOBODY), new Set()))).toEqual([
      'open',
      'held',
    ]);
  });
});

describe('what the org picked', () => {
  it('is its pieces; a picked portal is not among them', () => {
    expect(
      ids(
        pickedPieces([
          { kind: 'portal', portal: portal('p') },
          { kind: 'piece', piece: piece('held'), topUp: false },
          { kind: 'piece', piece: piece('fire'), topUp: false },
        ])
      )
    ).toEqual(['fire', 'held']);
  });
});

describe('the portals to go into next', () => {
  const all = ['a', 'b', 'c', 'd'].map(portal);
  const order = (picks: string[], yours: string[], open: string[]): string[] =>
    gatesOf(
      all,
      picks.map((id) => ({ kind: 'portal' as const, portal: portal(id) })),
      new Set(yours),
      (p) => open.includes(p.pageId)
    ).map((p) => p.pageId);

  it('leave out the ones they are in, and keep the org’s order', () => {
    expect(order([], ['b'], [])).toEqual(['a', 'c', 'd']);
  });

  it('put the picks first, then the ones open to them', () => {
    expect(order(['d'], [], ['c'])).toEqual(['d', 'c', 'a', 'b']);
    expect(order(['a', 'd'], [], ['d'])).toEqual(['d', 'a', 'b', 'c']);
  });

  it('are none when they are in every one', () => {
    expect(order(['a'], ['a', 'b', 'c', 'd'], [])).toEqual([]);
  });
});
