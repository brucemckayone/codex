import { describe, expect, it } from 'vitest';
import type { PortalPath } from '$lib/for-you/portal-path';
import type { ForYouAccess } from '$lib/for-you/types';
import type { JourneyCardView } from '$lib/page-builder';
import {
  asked,
  askedHref,
  askedOf,
  isAsking,
  isClosed,
  type Mine,
  nextAt,
  nextUp,
  places,
  theirs,
  toGoInto,
  whoOpens,
} from './choose';

const NOBODY: ForYouAccess = {
  team: false,
  tierId: null,
  following: true,
  bought: [],
};
const ok = (value: Partial<ForYouAccess> = {}) => ({
  ok: true as const,
  value: { ...NOBODY, ...value },
});
const UNREAD = { ok: false as const };

const portal = (
  pageId: string,
  more: Partial<JourneyCardView> = {}
): JourneyCardView => ({
  pageId,
  slug: pageId,
  title: `Portal ${pageId}`,
  kicker: null,
  tagline: null,
  courseId: `course-${pageId}`,
  courseSlug: pageId,
  priceCents: 4900,
  stageCount: 1,
  practiceCount: 2,
  featured: false,
  coverImageUrl: null,
  ...more,
});

const pathOf = (id: string, next: boolean): PortalPath =>
  ({
    stages: [
      {
        id: `${id}-s`,
        name: 'Arriving',
        practices: [
          { contentId: `${id}-1`, title: 'The first breath', state: 'done' },
        ],
      },
    ],
    next: next
      ? { contentId: `${id}-1`, slug: 'first', title: 'The first breath' }
      : null,
  }) as unknown as PortalPath;

const mine = (pageId: string, more: Partial<Mine> = {}): Mine => ({
  ...portal(pageId),
  completedPractices: 1,
  totalPractices: 2,
  percent: 50,
  status: 'in-progress',
  enrolledAt: '2026-12-01T00:00:00.000Z',
  lastActivityAt: '2026-12-20T00:00:00.000Z',
  completedAt: null,
  path: pathOf(pageId, true),
  ...more,
});
const over = (pageId: string, more: Partial<Mine> = {}) =>
  mine(pageId, {
    status: 'completed',
    path: pathOf(pageId, false),
    ...more,
  });
const ids = (list: readonly { pageId: string }[]) => list.map((p) => p.pageId);

describe('theirs', () => {
  it('has the ones to walk in the slider and the finished ones under it', () => {
    const { deck, finished } = theirs([
      over('f'),
      mine('new', { status: 'not-started', lastActivityAt: null }),
      mine('walked'),
    ]);
    expect(ids(deck)).toEqual(['walked', 'new']);
    expect(ids(finished)).toEqual(['f']);
  });

  it('gives the slider’s place to a finished one when none is left to walk', () => {
    const { deck, finished } = theirs([over('a'), over('b')]);
    expect(deck).toHaveLength(1);
    expect(finished).toHaveLength(1);
  });

  it('counts a finished one with a practice added since as one to walk', () => {
    const { deck, finished } = theirs([
      mine('a', { status: 'completed' }),
      over('b'),
    ]);
    expect(ids(deck)).toEqual(['a']);
    expect(ids(finished)).toEqual(['b']);
  });

  it('keeps one that has closed, last', () => {
    const { deck } = theirs([
      mine('ended', { open: false, path: null }),
      mine('old', { lastActivityAt: '2026-01-01T00:00:00.000Z' }),
    ]);
    expect(ids(deck)).toEqual(['old', 'ended']);
  });

  it('says a portal is closed only when that was said', () => {
    expect(isClosed(mine('a'))).toBe(false);
    expect(isClosed(mine('a', { path: null }))).toBe(false);
    expect(isClosed(mine('a', { path: null, noPath: 'failed' }))).toBe(false);
    expect(isClosed(mine('a', { path: null, noPath: 'closed' }))).toBe(true);
    expect(isClosed(mine('a', { open: false }))).toBe(true);
    expect(isClosed(mine('a', { open: true }))).toBe(false);
  });
});

describe('the ones to go into', () => {
  const all = [
    portal('buy'),
    portal('plan', { includedInTierIds: ['t'] }),
    portal('bought'),
    portal('mine'),
  ];

  it('leaves out theirs, and has what is bought and what is open first', () => {
    const access = ok({ tierId: 't', bought: ['course-bought'] });
    expect(ids(toGoInto(all, new Set(['mine']), access))).toEqual([
      'bought',
      'plan',
      'buy',
    ]);
  });

  it('keeps the space’s own order when what they hold was not read', () => {
    expect(ids(toGoInto(all, new Set(), UNREAD))).toEqual(ids(all));
  });

  it('gives five a place each, and of six only three', () => {
    const of = (n: number) => places(Array.from({ length: n }, (_, i) => i));
    expect(of(5)).toEqual({ big: [0, 1, 2, 3, 4], small: [] });
    expect(of(6)).toEqual({ big: [0, 1, 2], small: [3, 4, 5] });
  });
});

describe('what is asked of the page', () => {
  it('is in its address, and comes back out of it', () => {
    const one = { words: 'grief & bone', who: 'keep' as const };
    const url = new URL(askedHref(one), 'http://a.test');
    expect(askedOf(url.searchParams)).toEqual(one);
    expect(askedHref({ words: '  ', who: null })).toBe('/portals');
  });

  it('passes over a choice it does not know, and words with no letters', () => {
    const got = askedOf(new URLSearchParams('who=anyone&q=%20.'));
    expect(got.who).toBeNull();
    expect(isAsking(got)).toBe(false);
  });

  it('finds by the beginnings of words, whatever their accents', () => {
    const list = [
      portal('a', { title: 'Tending the Grief' }),
      portal('b', { tagline: 'A café by the shore' }),
      portal('c', { stageNames: ['Descent', 'Return'] }),
    ];
    const find = (words: string) =>
      ids(asked(list, { words, who: null }, ok()));
    expect(find('gri')).toEqual(['a']);
    expect(find('CAFE')).toEqual(['b']);
    expect(find('return')).toEqual(['c']);
    expect(find('the gri')).toEqual(['a']);
    expect(find('rief')).toEqual([]);
  });

  it('finds one of theirs by a practice in it', () => {
    expect(
      ids(asked([mine('a')], { words: 'breath', who: null }, ok()))
    ).toEqual(['a']);
  });

  it('sorts by who can open it', () => {
    const access = ok({ bought: ['course-c'] }).value;
    expect(whoOpens(portal('a'), access)).toBe('keep');
    const inAPlan = { priceCents: null, includedInTierIds: ['plan-1'] };
    expect(whoOpens(portal('b', inAPlan), access)).toBe('member');
    expect(whoOpens(portal('c'), access)).toBe('open');
    expect(whoOpens(mine('d'), access)).toBe('open');
  });

  it('has one that nothing may be offered for under none of them', () => {
    const held = mine('a', {
      open: false,
      path: null,
      disputeHold: 'purchase_dispute',
    });
    expect(whoOpens(held, NOBODY)).toBeNull();
    expect(whoOpens({ ...held, disputeHold: undefined }, NOBODY)).toBeNull();
    expect(whoOpens({ ...held, disputeHold: null }, NOBODY)).toBe('keep');
    const list = [held];
    for (const who of ['open', 'keep', 'member'] as const)
      expect(asked(list, { words: '', who }, ok())).toEqual([]);
    expect(asked(list, { words: '', who: null }, ok())).toEqual(list);
  });

  it('never says there is none for want of a read', () => {
    const one = { words: '', who: 'open' as const };
    expect(asked([portal('a')], one, ok())).toHaveLength(0);
    expect(asked([portal('a')], one, UNREAD)).toHaveLength(1);
  });
});

describe('how far they are in the next practice', () => {
  const row = { contentId: 'a-1', positionSeconds: 150, durationSeconds: 600 };

  it('is this device’s own place in it', () => {
    expect(nextAt(mine('a'), [row])).toBe(0.25);
    expect(nextAt(mine('b'), [row])).toBe(0);
  });

  it('is nothing once it is finished, or with no length or no path', () => {
    expect(nextAt(mine('a'), [{ ...row, completed: true }])).toBe(0);
    expect(nextAt(mine('a'), [{ ...row, durationSeconds: 0 }])).toBe(0);
    expect(nextAt(mine('a', { path: null }), [row])).toBe(0);
  });
});

describe('the bar’s next practice', () => {
  it('is the next one of the portal they are walking', () => {
    const next = nextUp([over('z'), mine('a')], null);
    expect(next?.title).toBe('The first breath');
    expect(next?.href).toContain('/a/');
  });

  it('is not there while something of that portal plays', () => {
    expect(nextUp([mine('a')], 'a-1')).toBeNull();
    expect(nextUp([mine('a')], 'something-else')).not.toBeNull();
  });

  it('is not there for one that is closed, whatever else came with it', () => {
    expect(nextUp([mine('a', { open: false })], null)).toBeNull();
    const held = mine('a', { disputeHold: 'purchase_dispute' });
    expect(nextUp([held, mine('b')], null)?.href).toContain('/b/');
  });

  it('is not there when no path was read', () => {
    expect(nextUp([mine('a', { path: null })], null)).toBeNull();
  });
});
