import { describe, expect, it } from 'vitest';
import {
  clock,
  kindLine,
  moreFromMaker,
  NOBODY_ACCESS,
  type PieceCourse,
  type PortalPlace,
  placeLine,
  portalRows,
  portalsHead,
  resumeSeconds,
} from './piece-page';

describe('kindLine (prototype H: "Video, 27 min")', () => {
  it('names the kind and its length', () => {
    expect(kindLine('video', 1200)).toBe('Video, 20 min');
    expect(kindLine('audio', 2100)).toBe('Recording, 35 min');
  });
  it('reads an article as a read', () => {
    expect(kindLine('written', 360)).toBe('Article, 6 min read');
  });
  it('is the kind alone with no length', () => {
    expect(kindLine('video', 0)).toBe('Video');
    expect(kindLine('written', null)).toBe('Article');
  });
  it('is the length alone for a kind it does not know', () => {
    expect(kindLine('podcast', 1200)).toBe('20 min');
    expect(kindLine('podcast', 0)).toBe('');
  });
});

describe('resumeSeconds (H: under way between 2% and 95%)', () => {
  it('picks up where it was left', () => {
    expect(
      resumeSeconds({
        positionSeconds: 564,
        durationSeconds: 1200,
        completed: false,
      })
    ).toBe(564);
  });
  it('starts over when barely begun, nearly done or finished', () => {
    expect(
      resumeSeconds({
        positionSeconds: 10,
        durationSeconds: 1200,
        completed: false,
      })
    ).toBeNull();
    expect(
      resumeSeconds({
        positionSeconds: 1170,
        durationSeconds: 1200,
        completed: false,
      })
    ).toBeNull();
    expect(
      resumeSeconds({
        positionSeconds: 600,
        durationSeconds: 1200,
        completed: true,
      })
    ).toBeNull();
  });
  it('has nothing to pick up without progress or a length', () => {
    expect(resumeSeconds(null)).toBeNull();
    expect(
      resumeSeconds({
        positionSeconds: 30,
        durationSeconds: 0,
        completed: false,
      })
    ).toBeNull();
  });
});

describe('clock (H: "Resume from 10:19")', () => {
  it('reads minutes and seconds, then hours', () => {
    expect(clock(564)).toBe('9:24');
    expect(clock(59.6)).toBe('0:59');
    expect(clock(3723)).toBe('1:02:03');
  });
});

/** A course as the content's course read gives it; the place fields optional, as an older read omits them. */
const course = (
  id: string,
  title: string,
  place?: Omit<PieceCourse, 'id' | 'slug' | 'title' | 'organizationSlug'>
): PieceCourse => ({
  id,
  slug: id,
  title,
  organizationSlug: 'of-blood-and-bones',
  coverImageUrl: null,
  ...place,
});

describe('portalRows: every portal the piece is in', () => {
  it('keeps every portal, in the order given, with how far you are in yours', () => {
    const rows = portalRows(
      [
        course('bone-deep', 'Bone Deep'),
        course('tending', 'Tending the Grief'),
      ],
      [{ id: 'bone-deep', percent: 50, done: 2, total: 4 }]
    );
    expect(rows.map((r) => r.id)).toEqual(['bone-deep', 'tending']);
    expect(rows[0].mine).toEqual({ percent: 50, done: 2, total: 4 });
    expect(rows[1].mine).toBeNull();
  });
  it('carries the place in each, from the read’s stage, position and total', () => {
    const rows = portalRows(
      [
        course('a', 'A', {
          stage: { number: 2, name: 'Listening' },
          position: 4,
          total: 11,
        }),
      ],
      []
    );
    expect(rows[0].place).toEqual({
      position: 4,
      total: 11,
      stageNumber: 2,
      stageName: 'Listening',
    });
    expect(placeLine(rows[0].place as PortalPlace)).toBe(
      'Practice 4 of 11, in stage II, Listening'
    );
  });
  it('has no place when the read has none (an older read)', () => {
    expect(portalRows([course('a', 'A')], [])[0].place).toBeNull();
  });
  it('has no place when the piece is not a published practice there', () => {
    const rows = portalRows(
      [course('a', 'A', { stage: null, position: null, total: 7 })],
      []
    );
    expect(rows[0].place).toBeNull();
  });
  it('leaves out a stage name that only repeats its number (H)', () => {
    expect(
      placeLine({
        position: 5,
        total: 26,
        stageNumber: 3,
        stageName: 'Stage 3',
      })
    ).toBe('Practice 5 of 26, in stage III');
  });
});

describe('portalRows: what a portal you are not in takes (H: "Open to you", or its price)', () => {
  const member = { ...NOBODY_ACCESS, tierId: 'gold' };
  const priced = course('a', 'A', { priceCents: 12000, includedInTierIds: [] });
  const inGold = course('b', 'B', {
    priceCents: 12000,
    includedInTierIds: ['gold'],
  });
  const planOnly = course('c', 'C', {
    priceCents: null,
    includedInTierIds: ['silver'],
  });
  const takes = (rows: ReturnType<typeof portalRows>): (string | null)[] =>
    rows.map((r) => r.takes);

  it('says its price to a visitor, and Members when only a plan opens it', () => {
    expect(takes(portalRows([priced, planOnly], [], NOBODY_ACCESS))).toEqual([
      '£120.00',
      'Members',
    ]);
  });
  it('is open to a member whose plan includes it, priced or not', () => {
    expect(takes(portalRows([inGold, priced], [], member))).toEqual([
      'Open to you',
      '£120.00',
    ]);
  });
  it('is open once bought, and to the team', () => {
    expect(
      takes(portalRows([priced], [], { ...NOBODY_ACCESS, bought: ['a'] }))
    ).toEqual(['Open to you']);
    expect(
      takes(portalRows([priced], [], { ...NOBODY_ACCESS, team: true }))
    ).toEqual(['Open to you']);
  });
  it('says nothing for one of yours (it shows how far you are), or with the access unread', () => {
    expect(
      takes(
        portalRows(
          [priced],
          [{ id: 'a', percent: 50, done: 1, total: 2 }],
          member
        )
      )
    ).toEqual([null]);
    expect(takes(portalRows([priced], [], null))).toEqual([null]);
  });
});

describe('portalsHead (H: the app journey aside, for every portal)', () => {
  const one = portalRows([course('a', 'Bone Deep')], []);
  const two = portalRows([course('a', 'Bone Deep'), course('b', 'Salt')], []);
  it('upsells the first portal from a free piece', () => {
    expect(portalsHead(one, true)).toEqual({
      kicker: 'If that lands',
      title: 'Keep going with Bone Deep',
      line: 'This is part of Bone Deep. Carry on along the whole path whenever you feel ready.',
    });
  });
  it('says where a piece sits otherwise', () => {
    expect(portalsHead(one, false)).toEqual({
      kicker: 'Part of a portal',
      title: 'Bone Deep',
      line: 'This stands on its own, or arrives inside Bone Deep.',
    });
    expect(portalsHead(two, false)).toEqual({
      kicker: 'Part of 2 portals',
      title: 'Where this sits',
      line: 'This stands on its own, or arrives inside either of these.',
    });
  });
});

describe('moreFromMaker (H: "More from {name}", four)', () => {
  const p = (id: string, creatorId: string) => ({
    id,
    creator: { id: creatorId, name: 'X' },
  });
  it('is their other pieces, never this one, four at most', () => {
    const items = [
      p('this', 'u1'),
      p('a', 'u1'),
      p('b', 'u2'),
      p('c', 'u1'),
      p('d', 'u1'),
      p('e', 'u1'),
      p('f', 'u1'),
    ];
    expect(
      moreFromMaker(items, { id: 'this', creatorId: 'u1' }).map((x) => x.id)
    ).toEqual(['a', 'c', 'd', 'e']);
  });
  it('is nothing without a maker', () => {
    expect(
      moreFromMaker([p('a', 'u1')], { id: 'this', creatorId: null })
    ).toEqual([]);
  });
});

describe('freshSaved: Saved is read once a visit', () => {
  it('is true the first time only', async () => {
    const { freshSaved } = await import('./piece-page');
    expect(freshSaved()).toBe(true);
    expect(freshSaved()).toBe(false);
  });
});

describe('savedOf: what Save keeps, from the page row', () => {
  it('takes the card fields, its length and its org', async () => {
    const { savedOf } = await import('./piece-page');
    expect(
      savedOf(
        {
          id: 'c1',
          slug: null,
          title: 'Ceremonial Cacao',
          description: null,
          thumbnailUrl: null,
          contentType: 'video',
          mediaItem: { durationSeconds: 1200, thumbnailUrl: 'thumbs/c1.webp' },
          organizationId: 'o1',
          categorySlugs: ['healing'],
          publishedAt: '2026-12-01T10:00:00.000Z',
        },
        'of-blood-and-bones'
      )
    ).toEqual({
      id: 'c1',
      slug: 'c1',
      title: 'Ceremonial Cacao',
      description: '',
      thumbnailUrl: 'thumbs/c1.webp',
      contentType: 'video',
      durationSeconds: 1200,
      organizationId: 'o1',
      organizationSlug: 'of-blood-and-bones',
      categorySlugs: ['healing'],
      publishedAt: '2026-12-01T10:00:00.000Z',
      readingSeconds: null,
    });
  });
});

describe('backWord: H says where Back goes ("Back to For you")', () => {
  it('names the place you came from', async () => {
    const { backWord } = await import('./piece-page');
    expect(backWord('/')).toBe('Back to For you');
    expect(backWord('/watch')).toBe('Back to Watch');
    expect(backWord('/topics/healing')).toBe('Back to Browse');
    expect(backWord('/library')).toBe('Back to Your library');
  });
  it('is For you from a direct link (Back goes there)', async () => {
    const { backWord } = await import('./piece-page');
    expect(backWord(null)).toBe('Back to For you');
  });
  it('is plain Back from somewhere unnamed', async () => {
    const { backWord } = await import('./piece-page');
    expect(backWord('/content/other')).toBe('Back');
  });
});

describe('waveOf: a recording’s still waveform (H, kit/piece.js wave)', () => {
  it('is 56 bars, each a height in percent, the same for the same piece', async () => {
    const { waveOf } = await import('./piece-page');
    const a = waveOf('sound-therapy');
    expect(a).toHaveLength(56);
    expect(a.every((h) => h >= 0 && h <= 100)).toBe(true);
    expect(waveOf('sound-therapy')).toEqual(a);
    expect(waveOf('ocean-breath')).not.toEqual(a);
  });
});
