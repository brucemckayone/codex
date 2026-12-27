import type { PortalDoc } from '@codex/shared-types';
import { describe, expect, it } from 'vitest';
import {
  type PortalAround,
  portalNeeds,
  priceFaults,
} from '../pure/portal-needs';
import { PORTAL_PAGES } from '../pure/portal-pages';

const stage = (...pieces: string[]): PortalDoc['stages'][number] => ({
  id: 's',
  name: '',
  gloss: '',
  about: '',
  picture: null,
  practices: pieces.map((content) => ({ content, tryIt: false })),
});
type Price = PortalDoc['price'];
const NO_PRICE: Price = {
  once: null,
  monthly: null,
  yearly: null,
  memberships: [],
};
const doc = (over: Partial<PortalDoc> = {}, price: Partial<Price> = {}) =>
  ({
    title: 'Quiet water',
    film: null,
    stages: [stage('a')],
    price: { ...NO_PRICE, once: 4900, ...price },
    ...over,
  }) as PortalDoc;
const NOBODY = { monthly: 0, yearly: 0 };
/** Never sold by the month or the year, and it can be. */
const NEVER: PortalAround['plan'] = {
  now: { monthly: null, yearly: null },
  last: null,
  payers: NOBODY,
  ready: true,
};
const around = (over: Partial<PortalAround> = {}): PortalAround => ({
  there: new Set(['a', 'b', 'f']),
  open: new Set(['a']),
  left: new Set(),
  memberships: new Set(['t']),
  makerIsHere: true,
  payoutsReady: true,
  spacePayoutsReady: true,
  plan: NEVER,
  pageLacks: [],
  ...over,
});

describe('a portal that can go on sale', () => {
  it('needs nothing', () => {
    expect(portalNeeds(doc(), around())).toEqual([]);
    expect(
      portalNeeds(doc({}, { monthly: 1000, yearly: 12_000 }), around())
    ).toEqual([]);
  });

  it('may be opened by a membership alone', () => {
    const price = { ...NO_PRICE, memberships: ['t'] };
    expect(portalNeeds(doc({ price }), around())).toEqual([]);
  });
});

describe('what a portal needs', () => {
  // A publish passes no such field on (`needsOf` in @codex/access), and a
  // browser's word is not enough: the day a page has one, it has to look.
  it('is nothing of its page’s own, for no page asks for a field', () => {
    expect(PORTAL_PAGES.flatMap(({ needs }) => [...needs])).toEqual([]);
  });

  it('is said in one order: that its maker left, what was deleted, what it can’t take in, then as the steps go, then its page', () => {
    const bare = doc({
      title: '  ',
      film: 'gone-film',
      stages: [stage('b', 'gone-piece'), stage('gone-piece')],
      price: { ...NO_PRICE, monthly: 50, yearly: 500 },
    });
    const all = {
      left: new Set(['b', 'gone-piece']),
      payoutsReady: false,
      spacePayoutsReady: false,
      pageLacks: ['guide'],
    };
    const gone = ['gone:gone-film', 'gone:gone-piece'];
    expect(portalNeeds(bare, around(all))).toEqual([
      ...gone,
      'left:b',
      'name',
      'practice',
      'price',
      'payouts',
      'payouts_space',
      'page:guide',
    ]);
    // Once its maker has left, nothing is asked that only they could put right.
    expect(portalNeeds(bare, around({ ...all, makerIsHere: false }))).toEqual([
      'maker_left',
      ...gone,
      'name',
      'practice',
      'price',
      'payouts_space',
      'page:guide',
    ]);
  });

  it('is a practice people can open: none, one not published, and one deleted are not', () => {
    for (const stages of [[], [stage()], [stage('b')]])
      expect(portalNeeds(doc({ stages }), around())).toEqual(['practice']);
    // Published once, and deleted since.
    expect(
      portalNeeds(
        doc({ stages: [stage('x')] }),
        around({ open: new Set(['x']) })
      )
    ).toEqual(['gone:x', 'practice']);
  });

  it('is a way in, or its price put right, and never both', () => {
    expect(portalNeeds(doc({ price: NO_PRICE }), around())).toEqual(['way_in']);
    for (const price of [
      { once: 0 },
      { once: 99 },
      { monthly: 1000 },
      { yearly: 9000 },
      { monthly: 1000, yearly: 12_001 },
      { monthly: 50, yearly: 500 },
    ])
      expect(
        portalNeeds(doc({ price: { ...NO_PRICE, ...price } }), around()),
        JSON.stringify(price)
      ).toEqual(['price']);
    expect(portalNeeds(doc({}, { once: 100 }), around())).toEqual([]);
  });

  it('is a way in when the only one was a membership that is gone', () => {
    const gone = { ...NO_PRICE, memberships: ['gone'] };
    const none = around({ payoutsReady: false });
    expect(portalNeeds(doc({ price: gone }), around())).toEqual(['way_in']);
    // Nothing is sold by it either.
    expect(portalNeeds(doc({ price: gone }), none)).toEqual(['way_in']);
    // Beside another way in it is only left out, as the page leaves it out.
    for (const price of [
      { ...gone, once: 4900 },
      { ...gone, memberships: ['gone', 't'] },
    ])
      expect(portalNeeds(doc({ price }), around())).toEqual([]);
  });

  it('is payouts, sold in whichever way, and only where it is sold', () => {
    const none = around({ payoutsReady: false });
    for (const price of [
      { once: 4900 },
      { monthly: 1000, yearly: 10_000 },
      { memberships: ['t'] },
    ])
      expect(
        portalNeeds(doc({ price: { ...NO_PRICE, ...price } }), none),
        JSON.stringify(price)
      ).toEqual(['payouts']);
    expect(portalNeeds(doc({ price: NO_PRICE }), none)).toEqual(['way_in']);
  });

  it('is not payouts as well, once whoever made it has left', () => {
    const none = { payoutsReady: false };
    expect(portalNeeds(doc(), around(none))).toEqual(['payouts']);
    expect(portalNeeds(doc(), around({ ...none, makerIsHere: false }))).toEqual(
      ['maker_left']
    );
  });

  it('is the space’s payouts, sold by the month and the year alone', () => {
    const none = around({ spacePayoutsReady: false });
    const needs = (price: Partial<Price>) =>
      portalNeeds(doc({ price: { ...NO_PRICE, ...price } }), none);
    expect(needs({ monthly: 1000, yearly: 10_000 })).toEqual(['payouts_space']);
    expect(needs({ once: 4900, memberships: ['t'] })).toEqual([]);
    expect(needs({})).toEqual(['way_in']);
  });
});

describe('while a monthly and a yearly price can’t be changed', () => {
  const now = { monthly: 900, yearly: 9000 };
  const needs = (price: Partial<Price>, over: Partial<PortalAround> = {}) =>
    portalNeeds(doc({ price: { ...NO_PRICE, once: 4900, ...price } }), {
      ...around({ plan: { ...NEVER, now, ready: false } }),
      ...over,
    });
  const never = { plan: { ...NEVER, ready: false } };

  it.each<[string, Partial<Price>, Partial<PortalAround>]>([
    ['a new month’s', { monthly: 1000, yearly: 9000 }, {}],
    ['a new year’s', { monthly: 900, yearly: 9500 }, {}],
    ['none any more', {}, {}],
    ['the first there is', { ...now }, never],
  ])('%s is what stands in the way', (_, price, over) => {
    expect(needs(price, over)).toEqual(['plan']);
  });

  it('the same prices go, and any other way in', () => {
    expect(needs(now)).toEqual([]);
    expect(needs({ ...now, once: 100, memberships: ['t'] })).toEqual([]);
    expect(needs({}, never)).toEqual([]);
  });

  it('one that is wrong is put right first', () => {
    expect(needs({ monthly: 1000 })).toEqual(['price']);
  });

  it('nothing does once they can be', () => {
    const plan = { ...NEVER, now };
    expect(needs({ monthly: 1, yearly: 1 }, { plan })).toEqual(['price']);
    expect(needs({ monthly: 1000, yearly: 9500 }, { plan })).toEqual([]);
  });
});

describe('a monthly and a yearly price that somebody pays', () => {
  const now = { monthly: 900, yearly: 9000 };
  const off = { monthly: null, yearly: null };
  type Plan = PortalAround['plan'];
  const both = { monthly: 2, yearly: 1 };
  const byMonth = { monthly: 2, yearly: 0 };
  const byYear = { monthly: 0, yearly: 1 };

  it.each<[string, Partial<Price>, Partial<Plan>, boolean]>([
    ['stays as it is', now, { now, payers: both }, true],
    ['is taken away', {}, { now, payers: both }, true],
    ['is put back', now, { now: off, last: now, payers: both }, true],
    [
      'is another month’s, and they pay by the year',
      { ...now, monthly: 1000 },
      { now, payers: byYear },
      true,
    ],
    [
      'is another month’s, and they pay by the month',
      { ...now, monthly: 1000 },
      { now, payers: byMonth },
      false,
    ],
    [
      'is a lower year’s, and they pay by the year',
      { ...now, yearly: 8000 },
      { now, payers: byYear },
      false,
    ],
    [
      'is another year’s, and they pay by the month',
      { ...now, yearly: 8000 },
      { now, payers: byMonth },
      true,
    ],
    [
      'is another after it was taken away',
      { ...now, monthly: 1000 },
      { now: off, last: now, payers: byMonth },
      false,
    ],
    [
      'is another after it was taken away, and nobody pays',
      { ...now, monthly: 1000 },
      { now: off, last: now },
      true,
    ],
    [
      'is one where nothing says what they pay',
      now,
      { now: off, payers: byMonth },
      false,
    ],
  ])('%s', (_, price, plan, goes) => {
    expect(
      portalNeeds(
        doc({ price: { ...NO_PRICE, once: 4900, ...price } }),
        around({ plan: { ...NEVER, ...plan } })
      )
    ).toEqual(goes ? [] : ['plan']);
  });
});

describe('what is wrong with a price', () => {
  const faults = (price: Partial<Price>) =>
    priceFaults({ ...NO_PRICE, ...price }).map((f) => `${f.price} ${f.why}`);

  it.each<[string, Partial<Price>, string[]]>([
    ['none is set', {}, []],
    ['each is right', { once: 100, monthly: 100, yearly: 1200 }, []],
    ['a year is the same as a month', { monthly: 500, yearly: 500 }, []],
    ['one is emptied, or too low', { once: 0 }, ['once low']],
    [
      'both are too low, which is said and not that one is too much',
      { monthly: 50, yearly: 99 },
      ['monthly low', 'yearly low'],
    ],
    ['there is no price for a year', { monthly: 500 }, ['yearly missing']],
    ['there is none for a month', { yearly: 500 }, ['monthly missing']],
    [
      'a year is more than twelve months',
      { monthly: 500, yearly: 6001 },
      ['yearly over_months'],
    ],
    [
      'a year is less than a month',
      { monthly: 500, yearly: 499 },
      ['yearly under_month'],
    ],
  ])('when %s', (_, price, said) => {
    expect(faults(price)).toEqual(said);
    // And the portal wants its price put right exactly then.
    expect(
      portalNeeds(doc({}, { once: 4900, ...price }), around()).includes('price')
    ).toBe(said.length > 0);
  });
});
