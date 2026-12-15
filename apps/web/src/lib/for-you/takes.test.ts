/**
 * What it takes (Codex-4mxee.5.4): "Members" or the price on every card not
 * open to this person, Bought on what they bought, nothing on what is open.
 */
import { describe, expect, it } from 'vitest';
import {
  accessLineOf,
  cardTakes,
  pickTakes,
  pickWords,
  portalAccessLineOf,
  portalCardWords,
  portalTakesOf,
  type TakesItem,
  takesLabel,
  takesOf,
} from './takes';
import type { ForYouAccess } from './types';

const OUTSIDE: ForYouAccess = {
  team: false,
  tierId: null,
  following: true,
  bought: [],
};
const MEMBER: ForYouAccess = { ...OUTSIDE, tierId: 'circle' };

const free: TakesItem = { id: 'free', isFree: true };
const forSale: TakesItem = {
  id: 'sale',
  isPurchasable: true,
  priceCents: 1200,
};
const onCircle: TakesItem = {
  id: 'circle-only',
  isTierGated: true,
  includedInTierIds: ['circle'],
};
const onInner: TakesItem = {
  id: 'inner-only',
  isTierGated: true,
  includedInTierIds: ['inner'],
};
const hybrid: TakesItem = {
  id: 'hybrid',
  isPurchasable: true,
  priceCents: 800,
  isTierGated: true,
  includedInTierIds: ['circle'],
};
const followers: TakesItem = { id: 'followers', isFollowerGated: true };

const say = (item: TakesItem, access: ForYouAccess) =>
  takesLabel(takesOf(item, access));

describe('takesOf: what a piece takes, for this person', () => {
  it('says nothing on what is open', () => {
    expect(say(free, OUTSIDE)).toBeNull();
    expect(say(onCircle, MEMBER)).toBeNull();
    expect(say(hybrid, MEMBER)).toBeNull();
    expect(say(followers, OUTSIDE)).toBeNull();
  });

  it('a members’ piece says Members, to anyone it is not open to', () => {
    expect(say(onCircle, OUTSIDE)).toBe('Members');
    expect(say(onInner, MEMBER)).toBe('Members');
  });

  it('a piece for sale says its price in pounds, by the app’s formatter', () => {
    expect(say(forSale, OUTSIDE)).toBe('£12.00');
    expect(say(forSale, MEMBER)).toBe('£12.00');
    expect(say(hybrid, OUTSIDE)).toBe('£8.00');
  });

  it('what they bought says Bought', () => {
    expect(say(forSale, { ...OUTSIDE, bought: ['sale'] })).toBe('Bought');
  });

  it('the team is told nothing: everything is open to them', () => {
    const team = { ...OUTSIDE, team: true };
    for (const item of [forSale, onInner, followers]) {
      expect(say(item, team)).toBeNull();
    }
  });

  it('follower-gated, for someone who neither follows nor is a member', () => {
    const buyer = { ...OUTSIDE, following: false };
    expect(say(followers, buyer)).toBe('Followers');
    expect(say(followers, { ...MEMBER, following: false })).toBeNull();
  });
});

// A portal gets the rules a piece gets (Codex-4mxee.6): a card never prices
// what was bought, nor what the person's plan includes.
describe('portalTakesOf: what a portal takes', () => {
  const paid = {
    pageId: 'p1',
    courseId: 'c1',
    priceCents: 4500,
    includedInTierIds: [],
  };
  const hybrid = {
    pageId: 'p3',
    courseId: 'c3',
    priceCents: 6900,
    includedInTierIds: ['circle'],
  };
  const membership = {
    pageId: 'p2',
    courseId: 'c2',
    priceCents: null,
    includedInTierIds: ['circle'],
  };

  it('open once you are in it', () => {
    expect(takesOf2(paid, OUTSIDE, ['p1'])).toEqual({ kind: 'open' });
  });

  it('Bought once bought, never its price', () => {
    expect(
      takesLabel(portalTakesOf(paid, { ...OUTSIDE, bought: ['c1'] }, new Set()))
    ).toBe('Bought');
  });

  it('open to a member whose plan includes it, priced or not', () => {
    expect(takesOf2(hybrid, MEMBER)).toEqual({ kind: 'open' });
    expect(takesOf2(membership, MEMBER)).toEqual({ kind: 'open' });
    expect(portalAccessLineOf(hybrid, MEMBER, new Set())).toBe(
      'Included with membership'
    );
  });

  it('its price to a member whose plan does not include it', () => {
    expect(takesLabel(portalTakesOf(paid, MEMBER, new Set()))).toBe('£45.00');
    expect(portalAccessLineOf(paid, MEMBER, new Set())).toBeNull();
  });

  it('else its price, or Members when only a plan opens it', () => {
    expect(takesLabel(portalTakesOf(paid, OUTSIDE, new Set()))).toBe('£45.00');
    expect(takesLabel(portalTakesOf(membership, OUTSIDE, new Set()))).toBe(
      'Members'
    );
  });

  it('gives a portal card its words: a price, Members, Bought or the included line', () => {
    expect(portalCardWords(paid, OUTSIDE, new Set())).toEqual({
      priceCents: 4500,
      membershipLabel: null,
      accessLabel: null,
    });
    expect(portalCardWords(membership, OUTSIDE, new Set())).toEqual({
      priceCents: null,
      membershipLabel: 'Members',
      accessLabel: null,
    });
    expect(
      portalCardWords(paid, { ...OUTSIDE, bought: ['c1'] }, new Set())
    ).toEqual({
      priceCents: null,
      membershipLabel: null,
      accessLabel: 'Bought',
    });
    // Open on the plan: H's access 'members', so the card sizes its line as H.
    expect(portalCardWords(hybrid, MEMBER, new Set())).toEqual({
      priceCents: null,
      membershipLabel: null,
      accessLabel: 'Included with membership',
      included: true,
    });
  });
});

describe('pickTakes: a pick’s words', () => {
  const hybrid = {
    pageId: 'p3',
    courseId: 'c3',
    priceCents: 6900,
    includedInTierIds: ['circle'],
  };
  it('says what opens it when it takes nothing, as H’s Picked does', () => {
    const portalPick = { kind: 'portal' as const, portal: hybrid as never };
    expect(pickTakes(portalPick, { ok: true, value: MEMBER }, new Set())).toBe(
      'Included with membership'
    );
    expect(pickTakes(portalPick, { ok: true, value: OUTSIDE }, new Set())).toBe(
      '£69.00'
    );
    expect(
      pickTakes(portalPick, { ok: true, value: MEMBER }, new Set(['p3']))
    ).toBeNull();
  });
});

// H's Picked (kit/feature.js `action`): a pick still to buy says what it is
// and its button the price, "Buy for £12.00", never the price beside "Watch".
describe('pickWords: a pick’s line and its button', () => {
  const piecePick = {
    kind: 'piece' as const,
    piece: forSale as never,
    topUp: false,
  };
  const portalPick = {
    kind: 'portal' as const,
    portal: {
      pageId: 'p3',
      courseId: 'c3',
      priceCents: 6900,
      includedInTierIds: ['circle'],
    } as never,
  };
  const read = (value: ForYouAccess) => ({ ok: true as const, value });

  it('a piece to buy: a single purchase, locked, and Buy for its price', () => {
    expect(pickWords(piecePick, read(OUTSIDE), new Set())).toEqual({
      line: 'A single purchase',
      cta: 'Buy for £12.00',
      locked: true,
    });
  });

  it('a portal to buy: a guided path, locked, and Buy for its price', () => {
    expect(pickWords(portalPick, read(OUTSIDE), new Set())).toEqual({
      line: 'A guided path',
      cta: 'Buy for £69.00',
      locked: true,
    });
  });

  it('one the plan opens keeps its verb and says so', () => {
    expect(pickWords(portalPick, read(MEMBER), new Set())).toEqual({
      line: 'Included with membership',
      cta: null,
      locked: false,
    });
  });

  it('nothing while the access is unread', () => {
    expect(pickWords(piecePick, { ok: false }, new Set())).toBeNull();
  });
});

function takesOf2(
  portal: Parameters<typeof portalTakesOf>[0],
  access: ForYouAccess,
  yours: string[] = []
) {
  return portalTakesOf(portal, access, new Set(yours));
}

// The card's foot, where it takes nothing (prototype H, kit/card.js `foot`):
// the piece's own access, in words, so an open card still says what it is.
describe('accessLineOf: what an open piece is, in its foot', () => {
  it('says Free, Free for followers, or Included with membership', () => {
    expect(accessLineOf(free, OUTSIDE)).toBe('Free');
    expect(accessLineOf(followers, OUTSIDE)).toBe('Free for followers');
    expect(accessLineOf(onCircle, MEMBER)).toBe('Included with membership');
    expect(accessLineOf(hybrid, MEMBER)).toBe('Included with membership');
  });

  it('says nothing where it takes something: the takes words say that', () => {
    expect(accessLineOf(onCircle, OUTSIDE)).toBeNull();
    expect(accessLineOf(forSale, OUTSIDE)).toBeNull();
    expect(accessLineOf(forSale, { ...OUTSIDE, bought: ['sale'] })).toBeNull();
  });

  it('rides with a card’s takes, and never guesses with the access unread', () => {
    expect(cardTakes(free, { ok: true, value: OUTSIDE })).toEqual({
      takes: null,
      accessLine: 'Free',
      openAccess: 'free',
    });
    expect(cardTakes(onCircle, { ok: true, value: OUTSIDE })).toEqual({
      takes: 'Members',
      accessLine: null,
    });
    expect(cardTakes(free, { ok: false })).toEqual({ takes: null });
  });

  // H's d.access on an open card, so a style sizes its line as H's (round 4).
  it('says what opens an open piece, for its card: free, followers or members', () => {
    expect(cardTakes(onCircle, { ok: true, value: MEMBER })).toMatchObject({
      accessLine: 'Included with membership',
      openAccess: 'members',
    });
    expect(cardTakes(followers, { ok: true, value: OUTSIDE })).toMatchObject({
      openAccess: 'followers',
    });
    expect(cardTakes(forSale, { ok: true, value: OUTSIDE })).not.toHaveProperty(
      'openAccess'
    );
  });

  // Prototype H's card: a piece to buy says Buy, never Watch (Codex-4mxee.6).
  it('says a piece is to buy only when it takes a price', () => {
    expect(cardTakes(forSale, { ok: true, value: OUTSIDE })).toMatchObject({
      buy: true,
    });
    expect(
      cardTakes(forSale, { ok: true, value: { ...OUTSIDE, bought: ['sale'] } })
    ).not.toHaveProperty('buy');
    expect(
      cardTakes(onCircle, { ok: true, value: OUTSIDE })
    ).not.toHaveProperty('buy');
  });
});
