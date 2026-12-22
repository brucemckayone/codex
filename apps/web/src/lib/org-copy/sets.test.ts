/**
 * The org's sets as Watch, Listen and Read draw them (Codex-4mxee.10.9), and
 * where Browse opens, from what the browser holds.
 */
import { describe, expect, it } from 'vitest';
import type { Piece } from '$lib/kinds/filters';
import {
  browsePath,
  cookieIn,
  kindViewOf,
  LAST_KIND_COOKIE,
  lastKindCookie,
  lastKindOf,
  type OrgCatalogue,
  type OrgSets,
} from './sets';

const piece = (id: string, contentType: Piece['contentType']): Piece => ({
  id,
  slug: id,
  title: id,
  contentType,
  thumbnail: null,
  durationSeconds: 600,
  publishedAt: '2026-12-01T00:00:00.000Z',
  featured: false,
  categorySlugs: ['ritual'],
  organizationSlug: 'org',
  creator: { id: 'c1', name: 'Ada' },
});

function catalogue(counts: {
  video: number;
  audio: number;
  written: number;
}): OrgCatalogue {
  const kind = (type: Piece['contentType'], n: number) => ({
    ok: true as const,
    pieces: Array.from({ length: n }, (_, i) => piece(`${type}${i}`, type)),
    total: n,
    capped: false,
  });
  return {
    kinds: {
      video: kind('video', counts.video),
      audio: kind('audio', counts.audio),
      written: kind('written', counts.written),
    },
    topics: {
      ok: true,
      value: [
        {
          id: 't1',
          name: 'Ritual',
          slug: 'ritual',
          coverImageUrl: null,
          contentCount: 1,
        },
      ],
    },
  };
}

const STANDING = {
  ok: true as const,
  value: { team: false, tierId: null, following: true, bought: [] as string[] },
};
const sets = (c = catalogue({ video: 2, audio: 1, written: 0 })): OrgSets => ({
  orgId: 'org-1',
  at: 1,
  catalogue: c,
  standing: STANDING,
});

describe('kindViewOf', () => {
  it('draws one kind of the catalogue, worded by the standing', () => {
    const view = kindViewOf(sets(), 'listen');
    expect(view).toMatchObject({
      kind: 'listen',
      type: 'audio',
      access: STANDING,
    });
    expect(view.read.ok && view.read.pieces.map((p) => p.id)).toEqual([
      'audio0',
    ]);
    expect(view.topics.map((t) => t.slug)).toEqual(['ritual']);
  });

  it('keeps the box when there are no sets at all, never "nothing here"', () => {
    expect(kindViewOf(null, 'watch')).toEqual({
      kind: 'watch',
      type: 'video',
      read: { ok: false },
      topics: [],
      access: { ok: false },
    });
  });

  it('draws one grid when the topics were not read', () => {
    const c = catalogue({ video: 1, audio: 0, written: 0 });
    c.topics = { ok: false };
    expect(kindViewOf(sets(c), 'watch').topics).toEqual([]);
  });

  it('words the cards by a follow pressed since the sets were read', () => {
    expect(kindViewOf(sets(), 'watch', false).access).toEqual({
      ok: true,
      value: { ...STANDING.value, following: false },
    });
    // An unread standing stays unread: a card never guesses.
    expect(
      kindViewOf({ ...sets(), standing: { ok: false } }, 'watch', true).access
    ).toEqual({
      ok: false,
    });
  });
});

describe('Browse opens', () => {
  const c = catalogue({ video: 0, audio: 2, written: 1 });

  it('the last kind while it has pieces, else the first kind that has any', () => {
    expect(browsePath('read', c)).toBe('/read');
    // No video at all: past Watch to Listen.
    expect(browsePath('watch', c)).toBe('/listen');
    expect(browsePath(undefined, c)).toBe('/listen');
  });

  it('the last kind or Watch when the catalogue is not held', () => {
    expect(browsePath('read', null)).toBe('/read');
    expect(browsePath(undefined, null)).toBe('/watch');
    expect(browsePath('nonsense', undefined)).toBe('/watch');
  });

  it('a kind whose read failed as one that has pieces (its page says it failed)', () => {
    const failed = catalogue({ video: 0, audio: 0, written: 0 });
    failed.kinds.video = { ok: false };
    expect(browsePath(undefined, failed)).toBe('/watch');
  });
});

describe('the last kind, remembered for Browse', () => {
  it('is a host-only cookie the page writes, for a year', () => {
    expect(lastKindCookie('listen', true)).toBe(
      `${LAST_KIND_COOKIE}=listen; Path=/; Max-Age=31536000; SameSite=Lax; Secure`
    );
    expect(lastKindCookie('read', false)).not.toContain('Secure');
  });

  it('reads the new cookie first, then the old httpOnly one, and nothing else', () => {
    const read = cookieIn(
      'theme=dark; codex-kind=read; codex-last-kind=listen'
    );
    expect(lastKindOf(read)).toBe('listen');
    expect(lastKindOf(cookieIn('codex-kind=read'))).toBe('read');
    expect(lastKindOf(cookieIn('codex-last-kind=studio'))).toBeUndefined();
    expect(lastKindOf(cookieIn(''))).toBeUndefined();
  });
});
