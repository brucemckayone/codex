/**
 * The You page's "Your place at <org>" (Codex-4mxee.10.5; prototype H,
 * kit/app.js `viewYou`): follow, own, member, each on or off, in H's order
 * and words.
 */
import { describe, expect, it } from 'vitest';
import type { Piece } from '$lib/kinds/filters';
import { installLine, placeOf, rungsOf, spelled, type YouPlace } from './place';

const piece = (id: string, over: Partial<Piece> = {}): Piece => ({
  id,
  slug: id,
  title: id,
  contentType: 'video',
  thumbnail: null,
  durationSeconds: null,
  publishedAt: null,
  featured: false,
  categorySlugs: [],
  organizationSlug: null,
  creator: { id: 'c', name: null },
  ...over,
});

const PIECES: Piece[] = [
  piece('free1', { isFree: true }),
  piece('free2', { isFree: true }),
  piece('fol', { isFollowerGated: true }),
  piece('mem', { isTierGated: true, includedInTierIds: ['t1'] }),
  piece('buy1', { isPurchasable: true, priceCents: 1500 }),
  piece('buy2', { isPurchasable: true, priceCents: 900 }),
  piece('team', { isTeamOnly: true }),
];
const PORTALS = [
  { courseId: 'course-a', priceCents: 4900 },
  { courseId: 'course-b', priceCents: null },
];

const base = {
  following: true,
  member: false,
  team: false,
  tiers: [{ priceMonthly: 1500 }, { priceMonthly: 1000 }],
  bought: [] as string[],
  pieces: PIECES,
  portals: PORTALS,
};

describe('placeOf: where this person stands, from the reads', () => {
  it('counts what following opens: free and followers’ pieces', () => {
    expect(placeOf(base).freeCount).toBe(3);
  });

  it('reads where the membership stands: renews, ends, or a payment due', () => {
    const row = {
      status: 'active',
      cancelAtPeriodEnd: false,
      currentPeriodEnd: '2026-12-19T18:00:00.000Z',
    };
    expect(placeOf({ ...base, member: true, membership: row })).toMatchObject({
      standing: 'renews',
      endsOn: null,
    });
    expect(
      placeOf({
        ...base,
        member: true,
        membership: { ...row, cancelAtPeriodEnd: true },
      })
    ).toMatchObject({
      standing: 'ends',
      endsOn: '2026-12-19T18:00:00.000Z',
    });
    expect(
      placeOf({
        ...base,
        member: true,
        membership: { ...row, status: 'past_due' },
      }).standing
    ).toBe('due');
    expect(placeOf(base).standing).toBeNull();
  });

  it('counts only what was bought HERE: this org’s pieces and portals', () => {
    const place = placeOf({
      ...base,
      bought: ['buy1', 'course-a', 'elsewhere', 'other-course'],
    });
    expect(place.owned).toBe(2);
  });

  it('prices the cheapest single piece or portal', () => {
    expect(placeOf(base).cheapestCents).toBe(900);
    expect(
      placeOf({
        ...base,
        pieces: [],
        portals: [{ courseId: 'x', priceCents: 4900 }],
      }).cheapestCents
    ).toBe(4900);
    expect(
      placeOf({ ...base, pieces: [], portals: [] }).cheapestCents
    ).toBeNull();
  });

  it('offers the cheapest plan by its monthly price', () => {
    expect(placeOf(base).fromMonthlyCents).toBe(1000);
    expect(placeOf({ ...base, tiers: [] }).fromMonthlyCents).toBeNull();
  });
});

const place = (over: Partial<YouPlace> = {}): YouPlace => ({
  following: true,
  freeCount: 11,
  owned: 1,
  cheapestCents: 900,
  member: true,
  standing: 'renews',
  endsOn: null,
  team: false,
  fromMonthlyCents: 1000,
  ...over,
});

describe('rungsOf: H’s member, word for word', () => {
  it('ticks all three for a member who follows and owns one thing', () => {
    expect(rungsOf(place(), 'MARROW')).toEqual([
      {
        id: 'follow',
        on: true,
        head: 'You follow',
        text: 'Eleven free pieces are open to you.',
        offer: false,
      },
      {
        id: 'own',
        on: true,
        head: 'You own one thing',
        text: 'Yours to keep, whatever else changes.',
        offer: false,
      },
      {
        id: 'member',
        on: true,
        head: 'You are a member',
        text: 'Everything in the library is open to you.',
        offer: false,
        manage: 'quiet',
      },
    ]);
  });

  it('a member’s rung says when a cancelled membership ends, and a payment due (home-you U1/U2)', () => {
    const ends = rungsOf(
      place({ standing: 'ends', endsOn: '2026-12-19T18:00:00.000Z' }),
      'MARROW'
    )[2];
    expect(ends).toMatchObject({
      head: 'You are a member, until 19 December',
      text: 'Everything is open to you until 19 December.',
      manage: 'quiet',
    });
    const due = rungsOf(place({ standing: 'due' }), 'MARROW')[2];
    expect(due).toMatchObject({
      head: 'You are a member',
      text: 'A payment did not go through. Everything stays open while we try again.',
      manage: 'primary',
    });
  });

  it('says one free piece in the singular, and three things owned', () => {
    const [follow, own] = rungsOf(place({ freeCount: 1, owned: 3 }), 'MARROW');
    expect(follow.text).toBe('One free piece is open to you.');
    expect(own.head).toBe('You own three things');
  });

  it('offers a membership, priced, to someone who is not a member', () => {
    const rung = rungsOf(place({ member: false }), 'MARROW')[2];
    expect(rung).toEqual({
      id: 'member',
      on: false,
      head: 'Become a member',
      text: 'Everything in the library, from £10.00 a month.',
      offer: true,
    });
  });

  it('asks someone who owns nothing to buy one thing, from the cheapest', () => {
    const rung = rungsOf(place({ owned: 0 }), 'MARROW')[1];
    expect(rung).toEqual({
      id: 'own',
      on: false,
      head: 'Buy one thing',
      text: 'Single pieces and portals, from £9.00.',
      offer: false,
    });
  });

  it('leaves out a rung there is no way onto: nothing to buy, no plan on sale', () => {
    const ids = rungsOf(
      place({
        owned: 0,
        cheapestCents: null,
        member: false,
        fromMonthlyCents: null,
      }),
      'MARROW'
    ).map((r) => r.id);
    expect(ids).toEqual(['follow']);
  });

  it('ticks the team as having everything, with no offer', () => {
    const rung = rungsOf(place({ member: false, team: true }), 'MARROW')[2];
    expect(rung).toMatchObject({
      on: true,
      head: 'You are on the team',
      offer: false,
    });
  });

  it('says what following would open to someone who does not follow', () => {
    const rung = rungsOf(place({ following: false }), 'MARROW')[0];
    expect(rung).toEqual({
      id: 'follow',
      on: false,
      head: 'Follow MARROW',
      text: 'Eleven free pieces open once you follow.',
      offer: false,
    });
  });
});

describe('spelled: small counts in words, as H says them', () => {
  it('spells up to twelve, then digits', () => {
    expect(spelled(0)).toBe('no');
    expect(spelled(1)).toBe('one');
    expect(spelled(12)).toBe('twelve');
    expect(spelled(13)).toBe('13');
  });
});

describe('installLine: never says more than the install gives', () => {
  it('names the icon only when the org’s logo serves as one', () => {
    expect(installLine('MARROW', true)).toBe(
      'Opens like an app, with MARROW’s own icon and name.'
    );
    expect(installLine('MARROW', false)).toBe(
      'Opens like an app, with MARROW’s own name.'
    );
  });
});
