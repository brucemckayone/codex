import { describe, expect, it, vi } from 'vitest';
import type { ForYouAccess } from '$lib/for-you/types';
import type { Piece, PieceType } from '$lib/kinds/filters';
import type { PlaceSets } from '$lib/org-copy/place-sets';
import type { OrgCatalogue } from '$lib/org-copy/sets';
import type { TopicPortal } from '$lib/topics/page';
import { HOLDS_NOTHING } from '../piece';
import {
  givesOf,
  insideOf,
  NOT_READ,
  portalsForSale,
  type Theirs,
  VISITOR,
} from './holds';

const piece = (
  id: string,
  contentType: PieceType,
  day: number,
  more: Partial<Piece> = {}
): Piece => ({
  id,
  slug: id,
  title: id,
  contentType,
  thumbnail: null,
  durationSeconds: 60,
  publishedAt: `2026-12-${String(day).padStart(2, '0')}T00:00:00.000Z`,
  featured: false,
  categorySlugs: [],
  creator: { id: 'c', name: null },
  isTierGated: true,
  includedInTierIds: ['soul'],
  ...more,
});
const portal = (pageId: string, more: Partial<TopicPortal> = {}) =>
  ({
    pageId,
    slug: pageId,
    title: pageId,
    courseId: `c-${pageId}`,
    priceCents: null,
    ...more,
  }) as TopicPortal;

const of = (
  pieces: Piece[],
  portals: TopicPortal[] = [],
  capped = false
): OrgCatalogue => {
  const kind = (type: PieceType) => {
    const own = pieces.filter((one) => one.contentType === type);
    return { ok: true as const, pieces: own, total: own.length, capped };
  };
  return {
    kinds: {
      video: kind('video'),
      audio: kind('audio'),
      written: kind('written'),
    },
    portals: { ok: true, value: portals },
  };
};
const SOUL = [{ id: 'soul' }];

describe('what a plan gives', () => {
  const pieces = [
    piece('old-film', 'video', 1),
    piece('new-film', 'video', 9),
    piece('recording', 'audio', 3),
    piece('read', 'written', 20),
    piece('elsewhere', 'audio', 22, { includedInTierIds: ['other'] }),
    piece('free', 'video', 23, { isTierGated: false }),
  ];
  const portals = [portal('sold', { priceCents: 1 }), portal('in')];
  if (portals[1]) portals[1].includedInTierIds = ['soul'];

  it('is counted, with its newest recording, its newest film and a portal', () => {
    const { soul } = givesOf(of(pieces, portals), SOUL);
    expect(soul?.counted).toBe('four pieces and one portal');
    expect(soul?.night?.id).toBe('recording');
    expect(soul?.week?.id).toBe('new-film');
    expect(soul?.month?.pageId).toBe('in');
  });

  it('is by plan', () => {
    const gives = givesOf(of(pieces, portals), [...SOUL, { id: 'other' }]);
    expect(gives.other).toMatchObject({
      counted: 'one piece',
      week: null,
      month: null,
    });
    expect(gives.other?.night?.id).toBe('elsewhere');
  });

  it('has no number when the list was cut short, and still its pieces', () => {
    const { soul } = givesOf(of(pieces, portals, true), SOUL);
    expect(soul?.counted).toBe('');
    expect(soul?.week?.id).toBe('new-film');
  });

  it('is not said at all when the pieces or the portals were not read', () => {
    const { kinds } = of(pieces);
    expect(givesOf(undefined, SOUL)).toEqual({});
    expect(givesOf({ kinds, portals: { ok: false } }, SOUL)).toEqual({});
    expect(
      givesOf(
        {
          ...of([]),
          kinds: { ...of([]).kinds, audio: { ok: false } },
        } as OrgCatalogue,
        SOUL
      )
    ).toEqual({});
  });

  it('never shows a quiet picture there, though it is counted', () => {
    const { soul } = givesOf(
      of(
        [
          piece('held', 'audio', 9),
          piece('limpia-energy-cleansing', 'video', 9),
        ],
        [portal('held', { includedInTierIds: ['soul'] })]
      ),
      SOUL
    );
    expect(soul).toEqual({
      counted: 'two pieces and one portal',
      night: null,
      week: null,
      month: null,
    });
  });
});

describe('the portals somebody may be sold', () => {
  const all = [
    portal('dear', { priceCents: 4900 }),
    portal('least', { priceCents: 3500, includedInTierIds: ['soul'] }),
    portal('members', { includedInTierIds: ['soul'] }),
  ];
  const holding = (
    more: Partial<ForYouAccess>,
    yours: string[] = []
  ): Theirs => ({
    access: { ok: true, value: { ...HOLDS_NOTHING, ...more } },
    yours: { ok: true, value: yours.map((pageId) => ({ pageId })) },
  });
  const ids = (theirs: Theirs) =>
    portalsForSale(all, theirs)?.map(({ pageId }) => pageId) ?? null;

  it('are all of them, for a visitor, the least first', () => {
    expect(ids(VISITOR)).toEqual(['least', 'dear']);
  });

  it('never one that was bought, by itself or as theirs, open or not', () => {
    expect(ids(holding({ bought: ['c-dear'] }))).toEqual(['least']);
    // One of theirs that is closed or held is in the same list, and is not sold.
    expect(ids(holding({}, ['dear']))).toEqual(['least']);
    expect(ids(holding({ bought: ['c-dear'] }, ['least']))).toEqual([]);
  });

  it('nor one that is open to them another way', () => {
    expect(ids(holding({ tierId: 'soul' }))).toEqual(['dear']);
    expect(ids(holding({ team: true }))).toEqual([]);
  });

  it('are not known while either read of theirs is missing', () => {
    expect(ids(NOT_READ)).toBeNull();
    expect(ids({ ...VISITOR, yours: { ok: false } })).toBeNull();
    expect(ids({ ...VISITOR, access: { ok: false } })).toBeNull();
  });
});

describe('for somebody inside', () => {
  const sets = (answers: Record<string, unknown>) =>
    ({
      now: vi.fn(),
      later: async (name: string) => {
        const answer = answers[name];
        if (answer instanceof Error) throw answer;
        return answer;
      },
    }) as unknown as PlaceSets;

  it('is what the frame holds', async () => {
    const { gives, theirs } = insideOf(
      sets({
        catalogue: of([piece('film', 'video', 1)]),
        standing: { ok: true, value: { ...HOLDS_NOTHING, following: true } },
        activity: { yours: { ok: true, value: [{ pageId: 'mine' }] } },
      }),
      SOUL
    );
    expect((await gives).soul?.week?.id).toBe('film');
    expect(await theirs).toMatchObject({
      access: { ok: true, value: { following: true } },
      yours: { ok: true, value: [{ pageId: 'mine' }] },
    });
  });

  it('is not known where a set failed, or is not there', async () => {
    const down = new Error('down');
    const failed = insideOf(
      sets({ catalogue: down, standing: down, activity: down }),
      SOUL
    );
    expect(await failed.gives).toEqual({});
    expect(await failed.theirs).toEqual(NOT_READ);
    const empty = insideOf(sets({}), SOUL);
    expect(await empty.gives).toEqual({});
    expect(await empty.theirs).toEqual(NOT_READ);
  });
});
