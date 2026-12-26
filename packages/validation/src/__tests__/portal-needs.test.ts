import type { PortalDoc } from '@codex/shared-types';
import { describe, expect, it } from 'vitest';
import { type PortalAround, portalNeeds } from '../pure/portal-needs';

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
const around = (over: Partial<PortalAround> = {}): PortalAround => ({
  there: new Set(['a', 'b', 'f']),
  open: new Set(['a']),
  memberships: new Set(['t']),
  payoutsReady: true,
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
  it('is said in one order: what was deleted, then as the steps go, then its page', () => {
    const bare = doc({
      title: '  ',
      film: 'gone-film',
      stages: [stage('b', 'gone-piece'), stage('gone-piece')],
      price: { ...NO_PRICE, once: 50 },
    });
    expect(
      portalNeeds(bare, around({ payoutsReady: false, pageLacks: ['guide'] }))
    ).toEqual([
      'gone:gone-film',
      'gone:gone-piece',
      'name',
      'practice',
      'price',
      'payouts',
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
});
