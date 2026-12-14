/**
 * What it takes (Codex-4mxee.5.4): "Members" or the price on every card not
 * open to this person, Bought on what they bought, nothing on what is open.
 */
import { describe, expect, it } from 'vitest';
import {
  accessLineOf,
  cardTakes,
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

describe('portalTakesOf: what a portal takes', () => {
  const paid = { pageId: 'p1', priceCents: 4500 };
  const membership = { pageId: 'p2', priceCents: null };

  it('open once it is yours, or to a member', () => {
    expect(
      takesLabel(portalTakesOf(paid, OUTSIDE, new Set(['p1'])))
    ).toBeNull();
    expect(takesLabel(portalTakesOf(paid, MEMBER, new Set()))).toBeNull();
  });

  it('else its price, or Members when it has none', () => {
    expect(takesLabel(portalTakesOf(paid, OUTSIDE, new Set()))).toBe('£45.00');
    expect(takesLabel(portalTakesOf(membership, OUTSIDE, new Set()))).toBe(
      'Members'
    );
  });
});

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
    });
    expect(cardTakes(onCircle, { ok: true, value: OUTSIDE })).toEqual({
      takes: 'Members',
      accessLine: null,
    });
    expect(cardTakes(free, { ok: false })).toEqual({ takes: null });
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
