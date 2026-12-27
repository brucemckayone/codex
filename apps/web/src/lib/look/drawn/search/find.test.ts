import { describe, expect, it } from 'vitest';
import type { Piece, PieceType } from '$lib/kinds/filters';
import type { OrgCatalogue } from '$lib/org-copy/sets';
import { pieceHit, portalHit } from '$lib/search/screen';
import type { TopicPortal } from '$lib/topics/page';
import { topicForFeeling } from './feelings';
import {
  type Asked,
  find,
  heldAs,
  heldHits,
  partOf,
  saidAlready,
} from './find';

const piece = (
  id: string,
  title: string,
  over: Partial<Piece> = {}
): Piece => ({
  id,
  title,
  slug: id,
  contentType: 'video',
  thumbnail: null,
  durationSeconds: 600,
  publishedAt: '2026-12-01T00:00:00.000Z',
  featured: false,
  categorySlugs: [],
  organizationSlug: 'bones',
  creator: { id: 'lu', name: 'Luzura Peralta' },
  isFree: true,
  ...over,
});
const portal = (
  id: string,
  title: string,
  over: Partial<TopicPortal> = {}
): TopicPortal => ({
  pageId: id,
  title,
  slug: id,
  kicker: null,
  tagline: null,
  courseId: `course-${id}`,
  courseSlug: id,
  priceCents: 2000,
  stageCount: 3,
  practiceCount: 8,
  featured: false,
  coverImageUrl: null,
  ...over,
});
const kind = (...pieces: Piece[]) => ({
  ok: true as const,
  pieces,
  total: pieces.length,
  capped: false,
});
const none = { ok: true as const, pieces: [], total: 0, capped: false };

const catalogue: OrgCatalogue = {
  kinds: {
    video: kind(
      piece('copal', 'Copal and Smoke', { categorySlugs: ['ceremony'] }),
      piece('held', 'Held', { categorySlugs: ['healing'] })
    ),
    audio: kind(
      piece('ocean', 'Ocean Breath Meditation', {
        contentType: 'audio',
        categorySlugs: ['breathwork'],
        publishedAt: '2026-12-20T00:00:00.000Z',
      })
    ),
    written: kind(
      piece('linea', 'Líneage of the Mothers', { contentType: 'written' })
    ),
  },
  portals: {
    ok: true,
    value: [
      portal('bone', 'Bone Deep', {
        kicker: 'A four-practice descent',
        categorySlugs: ['somatics'],
      }),
    ],
  },
};
const NAMES: Record<string, string> = {
  ceremony: 'To mark Ceremony',
  healing: 'To mend Healing',
  breathwork: 'To settle Breathwork',
  somatics: 'To feel Somatics',
};
const topicWords = (slug: string) => NAMES[slug] ?? '';
const look = (words: string, over: Partial<Asked> = {}) =>
  find({
    tokens: words.split(' ').filter(Boolean),
    held: heldHits(catalogue),
    server: [],
    place: null,
    topicWords,
    ...over,
  });
const keys = (words: string, over?: Partial<Asked>) =>
  look(words, over).hits.map((hit) => hit.key);

describe('what is held', () => {
  it('is every piece, the newest first, and then the portals with their topics', () => {
    const held = heldHits(catalogue);
    expect(held.map((hit) => hit.key)).toEqual([
      'piece:ocean',
      'piece:copal',
      'piece:held',
      'piece:linea',
      'portal:bone',
    ]);
    expect(held.at(-1)?.topics).toEqual(['somatics']);
  });

  it('is what could be read: a kind that failed takes nothing else with it', () => {
    const kinds = {
      video: { ok: false as const },
      audio: none,
      written: kind(piece('w', 'A read', { contentType: 'written' })),
    } satisfies Record<PieceType, unknown>;
    expect(heldHits({ kinds, portals: { ok: false } })).toHaveLength(1);
    expect(heldHits(undefined)).toEqual([]);
  });
});

describe('finding', () => {
  it('needs each word to begin a word, in any order', () => {
    expect(keys('smoke copal')).toEqual(['piece:copal']);
    expect(keys('smo')).toEqual(['piece:copal']);
    // Not the middle of one: that is read as a slip of the pen.
    expect(look('moke').as).toBe('smoke');
    expect(keys('smoke ocean')).toEqual([]);
  });

  it('answers from the first letter, accents aside', () => {
    expect(keys('lineage')).toEqual(['piece:linea']);
    expect(keys('o')).toContain('piece:ocean');
  });

  it('knows a topic by its large words and its name, a kind by what people call it, and the maker', () => {
    expect(keys('settle')).toEqual(['piece:ocean']);
    expect(keys('breathwork')).toEqual(['piece:ocean']);
    expect(keys('films')).toEqual(['piece:copal', 'piece:held']);
    expect(keys('portals')).toEqual(['portal:bone']);
    expect(keys('luzura')).toHaveLength(4);
  });

  it('puts a title before a topic, and the place they came from first in a tie', () => {
    const held = [
      pieceHit(piece('a', 'Healing Hands'), null),
      pieceHit(piece('b', 'Tender', { categorySlugs: ['healing'] }), null),
    ];
    expect(keys('healing', { held })).toEqual(['piece:a', 'piece:b']);
    const tie = [
      pieceHit(piece('v', 'Smoke One'), null),
      pieceHit(piece('w', 'Smoke Two', { contentType: 'audio' }), null),
    ];
    expect(keys('smoke', { held: tie, place: 'audio' })[0]).toBe('piece:w');
  });

  it('puts a stranger’s face first only where its own name was typed', () => {
    const held = [
      pieceHit(
        piece('held', 'Held', {
          categorySlugs: ['healing'],
          publishedAt: '2026-12-30T00:00:00.000Z',
        }),
        null
      ),
      pieceHit(piece('other', 'Hands', { categorySlugs: ['healing'] }), null),
    ];
    expect(keys('healing', { held })).toEqual(['piece:other', 'piece:held']);
    expect(keys('held', { held })).toEqual(['piece:held']);
  });
});

describe('beside the server', () => {
  it('shows each thing once, with the description only the server has', () => {
    const server = [
      pieceHit(piece('copal', 'Copal and Smoke'), 'How to burn it well.'),
    ];
    const { hits } = look('smoke', { server });
    expect(hits).toHaveLength(1);
    expect(hits[0]?.description).toBe('How to burn it well.');
    expect(hits[0]?.topics).toEqual(['ceremony']);
  });

  it('adds what only a description says', () => {
    const server = [
      pieceHit(piece('new', 'Winter Altar'), 'With smoke, and salt.'),
    ];
    expect(keys('smoke', { server })).toEqual(['piece:copal', 'piece:new']);
  });

  it('keeps a portal that was found by a stage, last', () => {
    const server = [portalHit(portal('grief', 'Tending the Grief'))];
    expect(keys('smoke', { server })).toEqual(['piece:copal', 'portal:grief']);
    // One that is only held, and has none of the words, is not found.
    expect(keys('smoke')).toEqual(['piece:copal']);
  });
});

describe('a slip of the pen', () => {
  it('reads the nearest word, and says which', () => {
    expect(look('breth')).toMatchObject({ as: 'breath' });
    expect(keys('breth')).toEqual(['piece:ocean']);
    expect(look('ocaen')).toMatchObject({ as: 'ocean' });
    expect(look('meditatoin').as).toBe('meditation');
  });

  it('leaves alone what finds something, what is short, and what is near nothing', () => {
    expect(look('smoke').as).toBeNull();
    expect(look('zzz')).toMatchObject({ hits: [], as: null });
    expect(look('refrigerator')).toMatchObject({
      hits: [],
      as: null,
      tokens: ['refrigerator'],
    });
  });
});

describe('what is said of it', () => {
  const said =
    'A long evening practice with smoke and song, for the end of a hard week at home.';

  it('is the part that matches, cut at whole words', () => {
    expect(partOf(said, ['smoke'])).toBe(
      '…evening practice with smoke and song, for the end of…'
    );
    expect(partOf(said, ['long'])).toBe(
      'A long evening practice with smoke and song, for the…'
    );
    expect(partOf(said, ['copal'])).toBe('');
    expect(partOf(null, ['smoke'])).toBe('');
  });

  it('is needed only where the title and what stands beside it have not the words', () => {
    const hit = pieceHit(
      piece('copal', 'Copal and Smoke', { categorySlugs: ['ceremony'] }),
      'With resin.'
    );
    expect(saidAlready(hit, ['smoke', 'mark'], topicWords)).toBe(true);
    expect(saidAlready(hit, ['resin'], topicWords)).toBe(false);
  });
});

describe('a feeling', () => {
  const slugs = Object.keys(NAMES);

  it('leads to the nearest topic the space has', () => {
    expect(topicForFeeling(['tired'], slugs)).toBe('breathwork');
    expect(topicForFeeling(['stressful'], slugs)).toBe('breathwork');
    expect(topicForFeeling(['anxi'], slugs)).toBe('breathwork');
    expect(topicForFeeling(['i', 'feel', 'sad'], slugs)).toBe('healing');
  });

  it('leads nowhere for a word that may want more than a film', () => {
    for (const typed of [
      'panic',
      'panicking',
      'pain',
      'painful',
      'hurt',
      'hurting',
      'hur',
    ])
      expect(
        topicForFeeling(
          [typed],
          [
            ...slugs,
            'somatics',
            'ceremony',
            'ancestral-medicine',
            'sound-vibration',
          ]
        )
      ).toBeNull();
  });

  it('leads nowhere for a word it does not know, two letters, or a topic that is not here', () => {
    expect(topicForFeeling(['zebra'], slugs)).toBeNull();
    expect(topicForFeeling(['sa'], slugs)).toBeNull();
    expect(topicForFeeling(['mother'], slugs)).toBeNull();
  });
});

describe('what a portal holds', () => {
  const holds: Asked['holds'] = (hit) =>
    hit.portal ? ['The Descent', 'Night Breathing'] : [];

  it('finds the portal by a stage or a practice in it, after what is called so', () => {
    expect(keys('descent', { holds })).toEqual(['portal:bone']);
    expect(keys('night breath', { holds })).toEqual(['portal:bone']);
    // Its own name first: Ocean Breath Meditation, then the portal with such a practice.
    expect(keys('breath', { holds })).toEqual(['piece:ocean', 'portal:bone']);
  });

  it('says which, and nothing where its own name says it', () => {
    const bone = heldHits(catalogue).find((hit) => hit.portal);
    if (!bone || !holds) throw new Error('no portal');
    expect(heldAs(bone, ['night'], topicWords, holds)).toBe('Night Breathing');
    expect(heldAs(bone, ['bone', 'desc'], topicWords, holds)).toBe(
      'The Descent'
    );
    expect(heldAs(bone, ['bone'], topicWords, holds)).toBeNull();
    expect(heldAs(bone, [], topicWords, holds)).toBeNull();
  });
});
