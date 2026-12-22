import { describe, expect, it } from 'vitest';
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import type { Piece } from '$lib/kinds/filters';
import type { JourneyCardView } from '$lib/page-builder';
import {
  arrangeResults,
  carriedScope,
  filterGroups,
  markParts,
  NO_SCOPE,
  pieceHit,
  placeholderOf,
  portalHit,
  RECENT_KEPT,
  rankHits,
  readRecentSearches,
  rememberSearch,
  type ScopeContext,
  scopeChips,
  scopeLabel,
  toggleScope,
  whoChoicesOf,
  wordsOf,
} from './screen';

const url = (path: string) => new URL(`http://bones.lvh.me${path}`);

function piece(over: Partial<Piece> & { id: string; title: string }): Piece {
  return {
    slug: over.id,
    contentType: 'video',
    thumbnail: null,
    durationSeconds: 600,
    publishedAt: '2026-12-01T00:00:00.000Z',
    featured: false,
    categorySlugs: [],
    organizationSlug: 'bones',
    creator: { id: 'ada', name: 'Ada Okafor' },
    isFree: true,
    ...over,
  };
}

function portal(
  over: Partial<JourneyCardView> & { pageId: string; title: string }
): JourneyCardView {
  return {
    slug: over.pageId,
    kicker: null,
    tagline: null,
    courseId: `course-${over.pageId}`,
    courseSlug: over.pageId,
    priceCents: 2000,
    stageCount: 3,
    practiceCount: 8,
    featured: false,
    coverImageUrl: null,
    ...over,
  };
}

const access = (
  value: Partial<ForYouAccess> = {}
): ForYouRead<ForYouAccess> => ({
  ok: true,
  value: { team: false, tierId: null, following: true, bought: [], ...value },
});

const ctx = (over: Partial<ScopeContext> = {}): ScopeContext => ({
  access: access(),
  library: new Set(),
  yours: new Set(),
  ...over,
});

const names = {
  topic: (slug: string) =>
    ({ ritual: 'Ritual', healing: 'Healing' })[slug] ?? null,
  maker: (id: string) =>
    ({ ada: 'Ada Okafor', tomas: 'Tomas Reyes' })[id] ?? null,
};

describe('carriedScope: a search starts where you were', () => {
  it('a kind view carries its kind, its topic and its filters', () => {
    expect(
      carriedScope(url('/watch?topic=healing&who=open&len=short'))
    ).toEqual({
      ...NO_SCOPE,
      kind: 'video',
      topic: 'healing',
      who: 'open',
      len: 'short',
    });
    expect(carriedScope(url('/listen')).kind).toBe('audio');
    expect(carriedScope(url('/read')).kind).toBe('written');
  });

  it("a topic's page carries its topic", () => {
    expect(carriedScope(url('/topics/ritual'))).toEqual({
      ...NO_SCOPE,
      topic: 'ritual',
    });
  });

  it('Your library carries "in your library" and what you filtered it by', () => {
    expect(carriedScope(url('/library?kind=audio&topic=healing'))).toEqual({
      ...NO_SCOPE,
      lib: true,
      kind: 'audio',
      topic: 'healing',
    });
    expect(carriedScope(url('/library'))).toEqual({ ...NO_SCOPE, lib: true });
  });

  it('anywhere else searches everything', () => {
    expect(carriedScope(url('/'))).toEqual(NO_SCOPE);
    expect(carriedScope(url('/browse'))).toEqual(NO_SCOPE);
    expect(carriedScope(url('/watch?who=nonsense')).who).toBeNull();
  });
});

describe('words: matched by the start of each word, accents folded', () => {
  it('folds case and accents', () => {
    expect(wordsOf('Ixchel Morán, the loom')).toEqual([
      'ixchel',
      'moran',
      'the',
      'loom',
    ]);
  });

  it('marks the matched start of each word, keeping the accent in place', () => {
    expect(markParts('Breath like a tide', ['breath'])).toEqual([
      { text: 'Breath', mark: true },
      { text: ' like a tide', mark: false },
    ]);
    expect(markParts('Thirteen breaths', ['breath'])).toEqual([
      { text: 'Thirteen ', mark: false },
      { text: 'breath', mark: true },
      { text: 's', mark: false },
    ]);
    expect(markParts('Morán', ['mor'])).toEqual([
      { text: 'Mor', mark: true },
      { text: 'án', mark: false },
    ]);
    expect(markParts('Sapphire', ['fir'])).toEqual([
      { text: 'Sapphire', mark: false },
    ]);
  });
});

describe('rankHits: the title counts most, every word must start a word', () => {
  const inTitle = pieceHit(
    piece({ id: 'a', title: 'Breath like a tide' }),
    null
  );
  const inWords = pieceHit(
    piece({ id: 'b', title: 'Sleep', contentType: 'audio' }),
    'A breath that lengthens'
  );
  const inside = pieceHit(piece({ id: 'c', title: 'Sabreath' }), null);

  it('a title match comes before a description match, and a mid-word match is dropped', () => {
    const ranked = rankHits([inWords, inside, inTitle], ['breath'], {
      place: null,
      topicName: () => null,
    });
    expect(ranked.map((h) => h.key)).toEqual(['piece:a', 'piece:b']);
  });

  it('a topic named by the words counts', () => {
    const tagged = pieceHit(
      piece({ id: 'd', title: 'Untitled', categorySlugs: ['ritual'] }),
      null
    );
    expect(
      rankHits([tagged], ['rit'], { place: null, topicName: names.topic })
    ).toHaveLength(1);
  });

  it('where you came from wins a tie', () => {
    const video = pieceHit(piece({ id: 'v', title: 'Smoke' }), null);
    const audio = pieceHit(
      piece({ id: 'r', title: 'Smoke', contentType: 'audio' }),
      null
    );
    const ranked = rankHits([video, audio], ['smoke'], {
      place: 'audio',
      topicName: () => null,
    });
    expect(ranked[0]?.key).toBe('piece:r');
  });

  it('a portal found by its stages keeps a place at the foot', () => {
    const p = portalHit(portal({ pageId: 'p1', title: 'Bone Deep' }));
    expect(
      rankHits([p], ['listening'], { place: null, topicName: () => null })
    ).toHaveLength(1);
  });
});

describe('arrangeResults: a best match, then the kinds, then the rest', () => {
  const hits = [
    pieceHit(
      piece({ id: 'a', title: 'Breath like a tide', contentType: 'audio' }),
      null
    ),
    pieceHit(
      piece({ id: 'b', title: 'Thirteen breaths', contentType: 'audio' }),
      null
    ),
    pieceHit(piece({ id: 'c', title: 'Breathing the fire' }), null),
    pieceHit(
      piece({ id: 'd', title: 'Notes', contentType: 'written' }),
      'on breath'
    ),
    portalHit(portal({ pageId: 'p', title: 'The breath portal' })),
  ];

  it('the first hit is the best match when its title holds a word; each kind follows, in rank order', () => {
    const out = arrangeResults(hits, NO_SCOPE, ctx(), {
      tokens: ['breath'],
      place: null,
      cap: 3,
    });
    expect(out.count).toBe(5);
    expect(out.best?.key).toBe('piece:a');
    expect(out.groups.map((g) => [g.kind, g.total, g.shown.length])).toEqual([
      ['audio', 2, 1],
      ['video', 1, 1],
      ['written', 1, 1],
      ['portal', 1, 1],
    ]);
    expect(out.outside).toEqual([]);
  });

  it('the place you came from comes first', () => {
    const out = arrangeResults(hits, NO_SCOPE, ctx(), {
      tokens: ['breath'],
      place: 'written',
      cap: 3,
    });
    expect(out.groups[0]?.kind).toBe('written');
  });

  it('a group shows its cap and says there is more', () => {
    const many = Array.from({ length: 5 }, (_, i) =>
      pieceHit(piece({ id: `v${i}`, title: `Smoke ${i}` }), null)
    );
    const out = arrangeResults(many, NO_SCOPE, ctx(), {
      tokens: ['smoke'],
      place: null,
      cap: 3,
    });
    expect(out.groups[0]).toMatchObject({
      kind: 'video',
      total: 5,
      more: true,
    });
    expect(out.groups[0]?.shown).toHaveLength(3);
  });

  it('narrowed to a kind: one list, and what lies outside is kept apart, counted', () => {
    const out = arrangeResults(hits, { ...NO_SCOPE, kind: 'video' }, ctx(), {
      tokens: ['breath'],
      place: null,
      cap: 3,
    });
    expect(out.count).toBe(1);
    expect(out.best?.key).toBe('piece:c');
    expect(out.list).toEqual({ shown: [], total: 0 });
    expect(out.outside).toHaveLength(4);
  });

  it('no best match when no title holds a word', () => {
    const out = arrangeResults([hits[3] as never], NO_SCOPE, ctx(), {
      tokens: ['breath'],
      place: null,
      cap: 3,
    });
    expect(out.best).toBeNull();
  });
});

describe('filterGroups: each choice counts what it would leave', () => {
  const hits = [
    pieceHit(
      piece({
        id: 'a',
        title: 'A',
        categorySlugs: ['ritual'],
        durationSeconds: 300,
      }),
      null
    ),
    pieceHit(
      piece({
        id: 'b',
        title: 'B',
        contentType: 'audio',
        categorySlugs: ['ritual'],
        isFree: false,
        isTierGated: true,
      }),
      null
    ),
    pieceHit(
      piece({
        id: 'c',
        title: 'C',
        categorySlugs: ['healing'],
        creator: { id: 'tomas', name: 'Tomas Reyes' },
        durationSeconds: 2400,
      }),
      null
    ),
  ];

  it('kinds, topics and makers with their counts, following the other filters', () => {
    const scope = { ...NO_SCOPE, topic: 'ritual' };
    const out = filterGroups(hits, scope, ctx(), ['healing', 'ritual']);
    expect(out.everyKind).toBe(2);
    expect(out.kind.map((c) => [c.value, c.count])).toEqual([
      ['video', 1],
      ['audio', 1],
    ]);
    expect(out.topic.map((c) => [c.value, c.count, c.pressed])).toEqual([
      ['healing', 1, false],
      ['ritual', 2, true],
    ]);
    expect(out.maker.map((c) => c.value.id)).toEqual(['ada']);
  });

  it('who can play it shows only where there is a choice, never with the access unread', () => {
    expect(
      filterGroups(hits, NO_SCOPE, ctx(), []).who.map((c) => c.value)
    ).toEqual(['open', 'member']);
    expect(
      filterGroups(hits, NO_SCOPE, ctx({ access: { ok: false } }), []).who
    ).toEqual([]);
  });

  it('who can play it reads its choices over everything here, so a choice the words leave empty shows its 0', () => {
    const open = [hits[0], hits[2]] as typeof hits;
    expect(filterGroups(open, NO_SCOPE, ctx(), []).who).toEqual([]);
    expect(
      filterGroups(open, NO_SCOPE, ctx(), [], ['open', 'buy']).who.map((c) => [
        c.value,
        c.count,
      ])
    ).toEqual([
      ['open', 2],
      ['buy', 0],
    ]);
  });

  it('whoChoicesOf: Open to me only when something is not, the rest where some piece is', () => {
    expect(whoChoicesOf(['open', 'open', null])).toEqual([]);
    expect(whoChoicesOf(['open', 'buy'])).toEqual(['open', 'buy']);
    expect(whoChoicesOf(['member', 'buy'])).toEqual(['open', 'member', 'buy']);
    expect(whoChoicesOf(['member'])).toEqual(['open', 'member']);
  });

  it('In your library only with a library', () => {
    expect(filterGroups(hits, NO_SCOPE, ctx(), []).lib).toBeNull();
    expect(
      filterGroups(hits, NO_SCOPE, ctx({ library: new Set(['a']) }), []).lib
    ).toEqual({
      value: true,
      count: 1,
      pressed: false,
    });
  });

  it('pressing the one on takes it off', () => {
    const on = toggleScope(NO_SCOPE, 'topic', 'ritual');
    expect(on.topic).toBe('ritual');
    expect(toggleScope(on, 'topic', 'ritual').topic).toBeNull();
    expect(toggleScope(NO_SCOPE, 'lib', true).lib).toBe(true);
  });
});

describe('what the field and the chips say', () => {
  it('the field says where it looks', () => {
    expect(placeholderOf(NO_SCOPE, names, 'MARROW')).toBe(
      'Search all of MARROW'
    );
    expect(
      placeholderOf(
        { ...NO_SCOPE, kind: 'video', topic: 'ritual' },
        names,
        'MARROW'
      )
    ).toBe('Search videos in Ritual');
    expect(
      placeholderOf({ ...NO_SCOPE, lib: true, kind: 'audio' }, names, 'MARROW')
    ).toBe('Search recordings in your library');
    expect(placeholderOf({ ...NO_SCOPE, lib: true }, names, 'MARROW')).toBe(
      'Search your library'
    );
    expect(
      placeholderOf({ ...NO_SCOPE, topic: 'healing' }, names, 'MARROW')
    ).toBe('Search Healing');
  });

  it('the chips, each one tap from gone', () => {
    const scope = {
      ...NO_SCOPE,
      lib: true,
      kind: 'video' as const,
      maker: 'ada',
      who: 'open' as const,
    };
    expect(scopeChips(scope, names).map((c) => c.label)).toEqual([
      'In your library',
      'In Videos',
      'By Ada Okafor',
      'Open to me',
    ]);
    expect(scopeLabel(scope, names)).toBe(
      'in your library · Videos · by Ada Okafor · Open to me'
    );
    expect(scopeLabel(NO_SCOPE, names)).toBe('');
  });
});

describe('recent searches: this browser only, gated', () => {
  it('reads a list of searches, gated, de-duplicated and capped; anything else is none', () => {
    expect(readRecentSearches(null)).toEqual([]);
    expect(readRecentSearches('smoke')).toEqual([]);
    const read = readRecentSearches([
      { q: 'smoke', scope: { kind: 'video' }, label: 'in Videos' },
      { q: 'Smoke' },
      { q: 'ab' },
      'loose',
      { q: 'fire', scope: { kind: 'nonsense', lib: true } },
    ]);
    expect(read).toEqual([
      {
        q: 'smoke',
        scope: { kind: 'video', topic: null, lib: false },
        label: 'in Videos',
      },
      { q: 'fire', scope: { kind: null, topic: null, lib: true }, label: '' },
    ]);
    const many = Array.from({ length: 12 }, (_, i) => ({ q: `word${i}` }));
    expect(readRecentSearches(many)).toHaveLength(RECENT_KEPT);
  });

  it('a search is remembered first, once; below the floor nothing changes', () => {
    const one = rememberSearch(
      [],
      'smoke',
      { ...NO_SCOPE, kind: 'video' },
      'in Videos'
    );
    const two = rememberSearch(one, 'fire', NO_SCOPE, '');
    expect(rememberSearch(two, 'SMOKE', NO_SCOPE, '').map((r) => r.q)).toEqual([
      'SMOKE',
      'fire',
    ]);
    expect(rememberSearch(two, 'ab', NO_SCOPE, '')).toEqual(two);
  });
});
