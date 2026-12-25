import { describe, expect, it } from 'vitest';
import type { Piece } from '$lib/kinds/filters';
import type { PlaceSets } from '$lib/org-copy/place-sets';
import type { YouPlace } from '$lib/you/place';
import { namesOf } from '../plan-holds';
import { type HaveMore, haveOf, moreOf } from './have';

const piece = (id: string, over: Partial<Piece> = {}) => ({
  id,
  title: `Piece ${id}`,
  contentType: 'video',
  ...over,
});
const onPlan = { isTierGated: true, includedInTierIds: ['soul'] };
const portal = (courseId: string, over = {}) => ({
  courseId,
  title: `Portal ${courseId}`,
  ...over,
});
const SOUL = { id: 'soul', name: 'Soul Path', priceMonthly: 1500 };
const DEEP = { id: 'deep', name: 'Deep Path', priceMonthly: 4000 };

function setsWith({
  pieces = [
    piece('a', onPlan),
    piece('b', onPlan),
    piece('c', { isFree: true }),
  ],
  portals = [portal('x', { includedInTierIds: ['soul'] }), portal('y')],
  plans = [DEEP, SOUL],
  bought = [] as string[],
  membership = null as { tierId: string; tierName: string } | null,
  capped = false,
} = {}): PlaceSets {
  const sets = {
    catalogue: {
      kinds: { video: { ok: true, pieces, total: pieces.length, capped } },
      portals: { ok: true, value: portals },
      plans: { ok: true, value: plans },
    },
    standing: { ok: true, value: { bought, membership } },
  };
  return { now: (name: 'catalogue') => sets[name] } as unknown as PlaceSets;
}

const PLACE: YouPlace = {
  following: true,
  freeCount: 25,
  owned: 0,
  cheapestCents: 900,
  member: false,
  standing: null,
  endsOn: null,
  team: false,
  fromMonthlyCents: 1500,
};
const MORE: HaveMore = {
  whole: true,
  bought: [],
  plan: { name: 'Soul Path', pieces: 4, portals: 1 },
};
const have = (place: Partial<YouPlace> = {}, more: Partial<HaveMore> = {}) =>
  haveOf({ ...PLACE, ...place }, { ...MORE, ...more }, 'MARROW');
const one = (
  id: string,
  place: Partial<YouPlace> = {},
  more: Partial<HaveMore> = {}
) => have(place, more).find((h) => h.id === id);

describe('the facts beside where they stand', () => {
  it('counts what their own plan opens, and nobody else’s', () => {
    const more = moreOf(
      setsWith({ membership: { tierId: 'soul', tierName: 'Soul Path' } })
    );
    expect(more.plan).toEqual({ name: 'Soul Path', pieces: 2, portals: 1 });
    expect(more.whole).toBe(true);
  });

  it('offers the cheapest plan, less what they have bought already', () => {
    const more = moreOf(setsWith({ bought: ['a', 'x'] }));
    expect(more.plan).toEqual({ name: 'Soul Path', pieces: 1, portals: 0 });
    expect(more.bought).toEqual(['Piece a', 'Portal x']);
  });

  it('knows when a list was cut short', () => {
    expect(moreOf(setsWith({ capped: true })).whole).toBe(false);
    const portals = Array.from({ length: 48 }, (_, i) => portal(`p${i}`));
    expect(moreOf(setsWith({ portals })).whole).toBe(false);
  });

  it('has no plan to speak of when none is on sale', () => {
    expect(moreOf(setsWith({ plans: [] })).plan).toBeNull();
  });
});

describe('a membership', () => {
  it('is what it opens, counted', () => {
    expect(one('member', { member: true, standing: 'renews' })).toEqual({
      id: 'member',
      on: true,
      head: 'You are a member.',
      text: 'Soul Path opens four pieces and one portal to you, for as long as you stay.',
      go: { href: '/membership', label: 'Your membership' },
    });
  });

  it('says no number when a list was cut short', () => {
    const said = one(
      'member',
      { member: true, standing: 'renews' },
      { whole: false }
    );
    expect(said?.text).toBe(
      'What Soul Path opens is open to you, for as long as you stay.'
    );
    expect(one('member', {}, { whole: false })?.text).toBe(
      'Soul Path is £15 a month.'
    );
  });

  it('that was cancelled says until when', () => {
    const ends = one('member', {
      member: true,
      standing: 'ends',
      endsOn: '2031-01-19T18:00:00.000Z',
    });
    expect(ends?.head).toBe('You are a member, for now.');
    expect(ends?.text).toContain('until 19 January 2031');
    const undated = one('member', { member: true, standing: 'ends' });
    expect(undated?.text).toContain('the end of what you have paid for');
  });

  it('with a payment due is an open ring, and still first', () => {
    const [first] = have({ member: true, standing: 'due', owned: 1 });
    expect(first).toMatchObject({
      id: 'member',
      on: false,
      head: 'A payment did not go through.',
      go: { href: '/membership' },
    });
  });

  it('they do not have is offered with its price, after what is theirs', () => {
    const all = have({ owned: 1 }, { bought: ['Held'] });
    expect(all.map((h) => h.id)).toEqual(['own', 'follow', 'member']);
    expect(all[2]).toMatchObject({
      on: false,
      text: 'Soul Path opens four pieces and one portal, for £15 a month.',
      go: { href: '/membership', label: 'See Soul Path' },
    });
  });

  it('is never offered when none is on sale, nor to the team', () => {
    expect(
      one('member', { fromMonthlyCents: null }, { plan: null })
    ).toBeUndefined();
    const team = have({ team: true, following: false });
    expect(team).toEqual([
      {
        id: 'member',
        on: true,
        head: 'You are on the team.',
        text: 'Everything here is open to you.',
      },
    ]);
  });
});

describe('what they own', () => {
  it('is named while it is few, and is in the library after that', () => {
    expect(one('own', { owned: 1 }, { bought: ['Held'] })).toMatchObject({
      head: 'You own one thing.',
      text: 'Held. Yours to keep, whatever else changes.',
      go: undefined,
    });
    expect(one('own', { owned: 3 }, { bought: ['A', 'B', 'C'] })).toMatchObject(
      {
        head: 'You own three things.',
        text: 'A, B and C. Yours to keep, whatever else changes.',
        go: { href: '/library?part=bought' },
      }
    );
    expect(
      one('own', { owned: 4 }, { bought: ['A', 'B', 'C', 'D'] })?.text
    ).toBe('Yours to keep, whatever else changes.');
  });

  it('names nothing when the names and the count do not agree', () => {
    expect(one('own', { owned: 2 }, { bought: ['A'] })?.text).toBe(
      'Yours to keep, whatever else changes.'
    );
  });

  it('nothing yet says from what price; nothing for sale says nothing', () => {
    expect(one('own')).toMatchObject({
      on: false,
      text: 'Single pieces and portals are yours to keep, from £9.',
    });
    expect(one('own', { cheapestCents: null })).toBeUndefined();
  });
});

describe('joining: never “follow”, which nothing inside says', () => {
  it.each([
    [25, true, '25 pieces are open to you, and your place'],
    [7, true, 'Seven pieces are open to you, and your place'],
    [1, true, 'One piece is open to you'],
    [0, true, 'Your place is kept in all you start.'],
    [25, false, 'The free pieces are open to you'],
  ])('%i open, the whole list read: %s', (freeCount, whole, text) => {
    const said = one('follow', { freeCount }, { whole });
    expect(said?.on).toBe(true);
    expect(said?.head).toBe('You have joined MARROW.');
    expect(said?.text).toContain(text);
  });

  it('they do not: what it would open, with an open ring', () => {
    expect(one('follow', { following: false })).toMatchObject({
      on: false,
      head: 'You have not joined MARROW.',
      text: '25 pieces open once you do.',
    });
  });
});

it('names are said as a person says them', () => {
  expect(namesOf([])).toBe('');
  expect(namesOf(['A'])).toBe('A');
  expect(namesOf(['A', 'B'])).toBe('A and B');
});
