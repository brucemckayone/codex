/**
 * What it takes (Codex-4mxee.5.4): "Members" or the price on every card not
 * open to this person, Bought on what they bought, nothing on what is open.
 */
import { describe, expect, it } from 'vitest';
import {
  accessLineOf,
  cardTakes,
  pickTakes,
  pickVerb,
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
const read = (value: ForYouAccess) => ({ ok: true as const, value });
/** Their portals, as read: none of them, unless some are named. */
const theirs = (...pageIds: string[]) => ({
  ok: true as const,
  value: pageIds.map((pageId) => ({ pageId })),
});
const UNREAD = { ok: false as const };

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
    expect(portalCardWords(paid, read(OUTSIDE), theirs())).toEqual({
      priceCents: 4500,
      membershipLabel: null,
      accessLabel: null,
    });
    expect(portalCardWords(membership, read(OUTSIDE), theirs())).toEqual({
      priceCents: null,
      membershipLabel: 'Members',
      accessLabel: null,
    });
    expect(
      portalCardWords(paid, read({ ...OUTSIDE, bought: ['c1'] }), theirs())
    ).toEqual({
      priceCents: null,
      membershipLabel: null,
      accessLabel: 'Bought',
    });
    // Open on the plan: H's access 'members', so the card sizes its line as H.
    expect(portalCardWords(hybrid, read(MEMBER), theirs())).toEqual({
      priceCents: null,
      membershipLabel: null,
      accessLabel: 'Included with membership',
      included: true,
    });
  });

  // Codex-3p1wp. Read and none are theirs is an answer, and so is a visitor,
  // of whom nothing is asked: the price stays. Not read is no answer.
  it('says nothing where what is theirs could not be read', () => {
    const NOTHING = {
      priceCents: null,
      membershipLabel: null,
      accessLabel: null,
    };
    for (const portal of [paid, membership, hybrid]) {
      expect(portalCardWords(portal, read(OUTSIDE), UNREAD)).toEqual(NOTHING);
      expect(portalCardWords(portal, UNREAD, theirs())).toEqual(NOTHING);
      expect(portalCardWords(portal, UNREAD, UNREAD)).toEqual(NOTHING);
    }
    const VISITOR = { ...OUTSIDE, following: false };
    for (const who of [OUTSIDE, VISITOR]) {
      expect(portalCardWords(paid, read(who), theirs()).priceCents).toBe(4500);
    }
    expect(
      portalCardWords(paid, read(OUTSIDE), theirs(paid.pageId)).priceCents
    ).toBeNull();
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

  it('a piece to buy: a single purchase, locked, and Buy for its price', () => {
    expect(pickWords(piecePick, read(OUTSIDE), theirs())).toEqual({
      line: 'A single purchase',
      cta: 'Buy for £12.00',
      locked: true,
      open: false,
    });
  });

  it('a portal to buy: a guided path, locked, and Buy for its price', () => {
    expect(pickWords(portalPick, read(OUTSIDE), theirs())).toEqual({
      line: 'A guided path',
      cta: 'Buy for £69.00',
      locked: true,
      open: false,
    });
  });

  it('one the plan opens keeps its verb and says so', () => {
    expect(pickWords(portalPick, read(MEMBER), theirs())).toEqual({
      line: 'Included with membership',
      cta: null,
      locked: false,
      open: true,
    });
  });

  // Codex-4mxee.10.6 (H kit/feature.js `action`): only a pick open to you
  // plays where you are; one that takes something keeps its page.
  it('says whether it is open to you: free, bought or on your plan, never a gate', () => {
    const pick = (piece: TakesItem) => ({
      kind: 'piece' as const,
      piece: piece as never,
      topUp: false,
    });
    expect(pickWords(pick(free), read(OUTSIDE), theirs())?.open).toBe(true);
    expect(pickWords(pick(onCircle), read(MEMBER), theirs())?.open).toBe(true);
    expect(
      pickWords(pick(forSale), read({ ...OUTSIDE, bought: ['sale'] }), theirs())
        ?.open
    ).toBe(true);
    // OUTSIDE follows; someone who does not is gated.
    expect(
      pickWords(
        pick(followers),
        read({ ...OUTSIDE, following: false }),
        theirs()
      )?.open
    ).toBe(false);
    expect(pickWords(pick(onCircle), read(OUTSIDE), theirs())?.open).toBe(
      false
    );
  });

  it('nothing while the access is unread', () => {
    expect(pickWords(piecePick, UNREAD, theirs())).toBeNull();
  });

  // Codex-3p1wp: it may be theirs, so there is no "Buy for £69.00".
  it('nothing on a portal while which are theirs is unread; a piece is no portal', () => {
    expect(pickWords(portalPick, read(OUTSIDE), UNREAD)).toBeNull();
    expect(pickWords(piecePick, read(OUTSIDE), UNREAD)?.cta).toBe(
      'Buy for £12.00'
    );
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
// A followers', a members' and a paid piece in a portal they are in: the
// card asked for a follow, a membership and money for what they can open.
describe('a piece in a portal of theirs', () => {
  const NOBODY: ForYouAccess = { ...OUTSIDE, following: false };

  it.each([
    ['for sale', forSale, '£12.00'],
    ['for members', onCircle, 'Members'],
    ['for members or for sale', hybrid, '£8.00'],
    ['for followers', followers, 'Followers'],
  ])('%s: takes nothing, and has no Buy', (_kind, item, asks) => {
    expect(say(item, NOBODY)).toBe(asks);
    // A copy kept from before the read, and a portal that holds another piece.
    expect(say(item, { ...NOBODY, inPortals: ['another'] })).toBe(asks);

    const inIt = { ...NOBODY, inPortals: [item.id] };
    expect(say(item, inIt)).toBeNull();
    expect(cardTakes(item, { ok: true, value: inIt })).not.toHaveProperty(
      'buy'
    );
  });

  it('one they bought by itself still says Bought', () => {
    expect(
      say(forSale, { ...NOBODY, bought: ['sale'], inPortals: ['sale'] })
    ).toBe('Bought');
  });
});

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

  it('says a portal of theirs opens it, only where nothing else does', () => {
    const inside = {
      ...OUTSIDE,
      following: false,
      inPortals: ['sale', 'circle-only', 'hybrid', 'followers'],
    };
    for (const item of [forSale, onCircle, hybrid, followers]) {
      expect(accessLineOf(item, inside)).toBe('In a portal of yours');
    }
    expect(accessLineOf(followers, { ...inside, following: true })).toBe(
      'Free for followers'
    );
    expect(accessLineOf(hybrid, { ...inside, tierId: 'circle' })).toBe(
      'Included with membership'
    );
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

// Codex-4mxee.10.6 (H kit/feature.js `action`): Picked's verb is its own
// button. An open film or recording plays where you are; a piece still to
// buy goes to buy; anything else keeps the card's own page.
describe('pickVerb: what a pick’s verb does', () => {
  const piece = (contentType: 'video' | 'audio' | 'written') => ({
    kind: 'piece' as const,
    piece: { id: 'x', contentType } as never,
    topUp: false,
  });
  const portal = { kind: 'portal' as const, portal: { pageId: 'p' } as never };
  const open = { line: null, cta: null, locked: false, open: true };
  const toBuy = {
    line: 'A single purchase',
    cta: 'Buy for £6.00',
    locked: true,
    open: false,
  };
  const gated = {
    line: 'Free for followers',
    cta: null,
    locked: false,
    open: false,
  };

  it('an open film or recording plays here, where the page hosts the player', () => {
    expect(pickVerb(piece('video'), open, true)).toBe('play');
    expect(pickVerb(piece('audio'), open, true)).toBe('play');
    expect(pickVerb(piece('video'), open, false)).toBe('page');
  });

  it('a piece still to buy goes to buy; a portal to buy keeps its own page', () => {
    expect(pickVerb(piece('audio'), toBuy, true)).toBe('buy');
    expect(pickVerb(portal, toBuy, true)).toBe('page');
  });

  it('an article, a portal, one gated, or the access unread: its page', () => {
    expect(pickVerb(piece('written'), open, true)).toBe('page');
    expect(pickVerb(portal, open, true)).toBe('page');
    expect(pickVerb(piece('video'), gated, true)).toBe('page');
    expect(pickVerb(piece('video'), null, true)).toBe('page');
  });
});
