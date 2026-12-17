/**
 * For you, the org's half (Codex-4mxee.5.3): the rules its parts draw by.
 */
import { describe, expect, it } from 'vitest';
import type { JourneyCardView } from '$lib/page-builder';
import {
  type ForYouPick,
  libraryRow,
  liveTopics,
  pickCta,
  pickedLeavesOut,
  pickId,
  pickKicker,
  picksShown,
  portalsToStart,
  topicColumns,
} from './org';
import { picksKey, picksMemory, picksOf } from './picks';
import type { ForYouPiece } from './types';

function piece(id: string, over: Record<string, unknown> = {}): ForYouPiece {
  return {
    id,
    title: id,
    featured: false,
    thumbnailUrl: `https://cdn.test/${id}.webp`,
    mediaItem: null,
    ...over,
  } as unknown as ForYouPiece;
}

function portal(pageId: string, featured = false): JourneyCardView {
  return { pageId, slug: pageId, title: pageId, featured } as JourneyCardView;
}

const idsOf = (picks: ReturnType<typeof picksOf>) =>
  picks.map((p) => (p.kind === 'portal' ? p.portal.pageId : p.piece.id));

describe('picksOf: the org’s picks, topped up with the newest', () => {
  it('portals first, then pieces, in the org’s order', () => {
    const picks = picksOf(
      [portal('p1', true), portal('p2')],
      [
        piece('a', { featured: true }),
        piece('b', { featured: true }),
        piece('c'),
      ]
    );
    expect(idsOf(picks)).toEqual(['p1', 'a', 'b']);
  });

  it('tops up with the newest to three, and marks those New', () => {
    const picks = picksOf(
      [],
      [piece('n1'), piece('a', { featured: true }), piece('n2'), piece('n3')]
    );
    expect(idsOf(picks)).toEqual(['a', 'n1', 'n2']);
    expect(picks.map((p) => p.kind === 'piece' && p.topUp)).toEqual([
      false,
      true,
      true,
    ]);
  });

  it('a top-up needs a picture, as a pick does', () => {
    const picks = picksOf(
      [portal('p1', true)],
      [piece('bare', { thumbnailUrl: null }), piece('n1')]
    );
    expect(idsOf(picks)).toEqual(['p1', 'n1']);
  });

  it('with no picks of the org’s own, the newest three, none marked New', () => {
    const picks = picksOf(
      [],
      [piece('n1'), piece('n2'), piece('n3'), piece('n4')]
    );
    expect(idsOf(picks)).toEqual(['n1', 'n2', 'n3']);
    expect(picks.some((p) => p.kind === 'piece' && p.topUp)).toBe(false);
  });

  it('never more than six, whatever the org flags', () => {
    const many = Array.from({ length: 9 }, (_, i) =>
      piece(`f${i}`, { featured: true })
    );
    expect(picksOf([], many)).toHaveLength(6);
  });
});

describe('picksMemory: Picked steps back when it is the same as yesterday', () => {
  const KEY = picksKey(['a', 'b']);

  it('a first sight is remembered as today’s, and stays up top', () => {
    expect(picksMemory(undefined, KEY, '2026-12-13')).toEqual({
      foot: false,
      remember: `2026-12-13.${KEY}`,
    });
  });

  it('the same picks again today stay up top', () => {
    expect(picksMemory(`2026-12-13.${KEY}`, KEY, '2026-12-13')).toEqual({
      foot: false,
      remember: null,
    });
  });

  it('the same picks as on an earlier day go to the foot, and the first day is kept', () => {
    expect(picksMemory(`2026-12-12.${KEY}`, KEY, '2026-12-13')).toEqual({
      foot: true,
      remember: null,
    });
  });

  it('new picks come back up, remembered from today', () => {
    const other = picksKey(['a', 'c']);
    expect(picksMemory(`2026-12-12.${KEY}`, other, '2026-12-13')).toEqual({
      foot: false,
      remember: `2026-12-13.${other}`,
    });
  });

  it('a broken memory is a first sight', () => {
    expect(picksMemory('nonsense', KEY, '2026-12-13').foot).toBe(false);
  });

  it('the key is the picks in their order', () => {
    expect(picksKey(['a', 'b'])).toBe(picksKey(['a', 'b']));
    expect(picksKey(['a', 'b'])).not.toBe(picksKey(['b', 'a']));
  });
});

describe('Explore by topic', () => {
  it('shows topics with something in them', () => {
    const live = liveTopics([
      { id: '1', name: 'A', slug: 'a', contentCount: 3 },
      { id: '2', name: 'B', slug: 'b', contentCount: 0 },
      { id: '3', name: 'C', slug: 'c' },
    ]);
    expect(live.map((t) => t.slug)).toEqual(['a', 'c']);
  });

  it('lays them out by how many, so no row is left with one', () => {
    expect([2, 3, 4, 5, 6, 7, 8, 9, 12, 30].map(topicColumns)).toEqual([
      2, 3, 4, 3, 3, 4, 4, 3, 4, 4,
    ]);
  });
});

describe('Also in the library and Portals to start', () => {
  it('the library row leaves out what the page already shows, eight at most', () => {
    const newest = Array.from({ length: 12 }, (_, i) => piece(`p${i}`));
    const row = libraryRow(newest, new Set(['p0', 'p2']));
    expect(row.map((p) => p.id)).toEqual([
      'p1',
      'p3',
      'p4',
      'p5',
      'p6',
      'p7',
      'p8',
      'p9',
    ]);
  });

  it('portals to start: neither yours nor already picked', () => {
    const left = portalsToStart(
      [portal('mine'), portal('picked', true), portal('open')],
      new Set(['picked']),
      new Set(['mine'])
    );
    expect(left.map((p) => p.pageId)).toEqual(['open']);
  });

  // Owner, 2026-12-13: "Leave repeats out". A piece Continue (or Start here)
  // already shows is not picked again, so no card is on the page twice.
  it('Picked leaves out what is already shown above it, and keeps the rest in order', () => {
    const picks: ForYouPick[] = [
      { kind: 'portal', portal: portal('tour', true) },
      { kind: 'piece', piece: piece('started'), topUp: false },
      { kind: 'piece', piece: piece('fresh'), topUp: true },
    ];
    expect(picksShown(picks, new Set(['started'])).map(pickId)).toEqual([
      'tour',
      'fresh',
    ]);
    expect(picksShown(picks, new Set()).map(pickId)).toEqual([
      'tour',
      'started',
      'fresh',
    ]);
  });

  // The owner, 2026-12-13: no card twice on the page. A portal Your portal
  // draws is left out of Picked, as a piece Continue holds is.
  it('leaves out the portals Your portal draws, with what Continue shows', () => {
    const picks: ForYouPick[] = [
      { kind: 'portal', portal: portal('tour', true) },
      { kind: 'piece', piece: piece('started'), topUp: false },
      { kind: 'piece', piece: piece('fresh'), topUp: true },
    ];
    const left = pickedLeavesOut(new Set(['started']), {
      ok: true,
      value: [{ pageId: 'tour' }],
    });
    expect(picksShown(picks, left).map(pickId)).toEqual(['fresh']);
    // Your portal unread: only what Continue shows.
    expect([...pickedLeavesOut(new Set(['started']), { ok: false })]).toEqual([
      'started',
    ]);
  });
});

describe('pickKicker: what a pick is, in words', () => {
  it('a top-up says New, its kind and its length', () => {
    const kicker = pickKicker({
      kind: 'piece',
      topUp: true,
      piece: piece('v', {
        contentType: 'video',
        mediaItem: { durationSeconds: 724 },
      }),
    });
    expect(kicker).toBe('New · Video · 12:04');
  });

  it('the org’s own pick is not marked New; an article has no length', () => {
    const kicker = pickKicker({
      kind: 'piece',
      topUp: false,
      piece: piece('w', {
        contentType: 'written',
        mediaItem: { durationSeconds: 300 },
      }),
    });
    expect(kicker).toBe('Article');
  });

  it('a portal says Portal and how many practices', () => {
    const one = { ...portal('p1', true), practiceCount: 1 };
    const many = { ...portal('p2', true), practiceCount: 8 };
    const none = { ...portal('p3', true), practiceCount: 0 };
    expect(pickKicker({ kind: 'portal', portal: one })).toBe(
      'Portal · 1 practice'
    );
    expect(pickKicker({ kind: 'portal', portal: many })).toBe(
      'Portal · 8 practices'
    );
    expect(pickKicker({ kind: 'portal', portal: none })).toBe('Portal');
  });
});

// Prototype H's Picked (kit/rows.js `pickCard`): each card ends on its verb.
describe('pickCta: what a pick lets you do, in H’s words', () => {
  it('Watch now, Listen now and Read now by kind; Look inside for a portal', () => {
    const of = (contentType: 'video' | 'audio' | 'written') =>
      pickCta({
        kind: 'piece',
        topUp: false,
        piece: piece(contentType, { contentType }),
      });
    expect(of('video')).toBe('Watch now');
    expect(of('audio')).toBe('Listen now');
    expect(of('written')).toBe('Read now');
    expect(pickCta({ kind: 'portal', portal: portal('p', true) })).toBe(
      'Look inside'
    );
  });
});
