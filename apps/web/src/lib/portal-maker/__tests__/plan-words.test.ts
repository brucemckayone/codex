/** What a monthly and a yearly price can't be while somebody pays it, in words. */
import type { PortalDocPrice } from '@codex/shared-types';
import { portalNeeds } from '@codex/validation/pure';
import { describe, expect, it } from 'vitest';
import { blankPortal } from '../blank';
import { heldIn, type Plan, planHeld, planOff, planStays } from '../plan-words';

const SOLD = { monthly: 1500, yearly: 15_000 };
const NOT = { monthly: null, yearly: null };
const plan = (over: Partial<Plan> = {}): Plan => ({
  now: SOLD,
  last: null,
  payers: { monthly: 12, yearly: 0 },
  ready: true,
  ...over,
});
const price = (over: Partial<PortalDocPrice>): PortalDocPrice => ({
  once: 4900,
  memberships: [],
  ...NOT,
  ...over,
});

describe('which of the two is held', () => {
  const stands: Pick<Plan, 'now' | 'last'>[] = [
    { now: SOLD, last: null },
    { now: NOT, last: SOLD },
    { now: NOT, last: null },
  ];
  const nexts = [
    SOLD,
    NOT,
    { monthly: 1600, yearly: 15_000 },
    { monthly: 1500, yearly: 16_000 },
    { monthly: 1600, yearly: 16_000 },
    { monthly: 1400, yearly: 14_000 },
  ];
  const counts = [0, 1, 7];

  // It is that rule, asked for each. One it holds and this doesn't would be
  // refused without a word of who pays.
  it('is there exactly where the one rule stops a publish', () => {
    let held = 0;
    for (const stand of stands)
      for (const next of nexts)
        for (const monthly of counts)
          for (const yearly of counts) {
            const of = plan({ ...stand, payers: { monthly, yearly } });
            const needs = portalNeeds(
              { ...blankPortal('Salt'), price: price(next) },
              {
                there: new Set(),
                open: new Set(),
                left: new Set(),
                memberships: new Set(),
                makerIsHere: true,
                payoutsReady: true,
                spacePayoutsReady: true,
                plan: of,
                pageLacks: [],
              }
            );
            const which = heldIn(next, of);
            expect([next, of, needs.includes('plan')]).toEqual([
              next,
              of,
              which.length > 0,
            ]);
            held += which.length;
          }
    expect(held).toBeGreaterThan(20);
  });

  it('goes by the interval', () => {
    const both = { monthly: 1600, yearly: 16_000 };
    expect(heldIn(both, plan())).toEqual(['monthly']);
    expect(heldIn(both, plan({ payers: { monthly: 0, yearly: 2 } }))).toEqual([
      'yearly',
    ]);
  });
});

describe('before anything is typed', () => {
  it.each<[string, Partial<Plan>, string]>([
    [
      'some pay by the month',
      {},
      '12 people pay £15 a month. While they do, that price can’t be changed.',
    ],
    [
      'one pays by the year',
      { payers: { monthly: 0, yearly: 1 } },
      'One person pays £150 a year. While they do, that price can’t be changed.',
    ],
    [
      'both',
      { payers: { monthly: 1, yearly: 5 } },
      'One person pays £15 a month. 5 people pay £150 a year. While they do, those prices can’t be changed.',
    ],
    [
      'it was taken away, and some pay still',
      { now: NOT, last: SOLD },
      '12 people pay £15 a month. While they do, it can only be that price again.',
    ],
    [
      'it was taken away, and both are paid still',
      { now: NOT, last: SOLD, payers: { monthly: 12, yearly: 1 } },
      '12 people pay £15 a month. One person pays £150 a year. While they do, it can only be those prices again.',
    ],
    ['nobody pays', { payers: { monthly: 0, yearly: 0 } }, ''],
    ['no such price can be set at all', { ready: false }, ''],
    ['nothing says what they pay', { now: NOT, last: null }, ''],
  ])('%s', (_, over, said) => {
    expect(planStays(plan(over))).toBe(said);
  });
});

describe('another price than it can be', () => {
  const mended = ({ mend }: ReturnType<typeof planHeld>, from: object) => {
    const doc = { ...blankPortal('Salt'), price: price(from) };
    mend(doc);
    return doc.price;
  };

  it('says only the one that is held, and puts both back as they were', () => {
    const next = { monthly: 1600, yearly: 16_000 };
    const held = planHeld(next, plan());
    expect([held.text, held.act]).toEqual([
      '12 people pay £15 a month. While they do, that price can’t be changed.',
      'Put it back',
    ]);
    // A year of £160 beside a month of £15 is nobody's choice.
    expect(mended(held, next)).toEqual(price(SOLD));
  });

  it('after it was taken away: says what it has to be, and makes it that', () => {
    const next = { monthly: 2000, yearly: 20_000 };
    const held = planHeld(next, plan({ now: NOT, last: SOLD }));
    expect([held.text, held.act]).toEqual([
      '12 people pay £15 a month. While they do, it can only be that price again.',
      'Make it £15 a month, £150 a year',
    ]);
    expect(mended(held, next)).toEqual(price(SOLD));
  });

  it('is taken off where nothing says what they pay', () => {
    const held = planHeld(SOLD, plan({ now: NOT, last: null }));
    expect([held.text, held.act]).toEqual([
      'It can’t be sold by the month from here yet.',
      'Take that price off',
    ]);
    expect(mended(held, SOLD)).toEqual(price(NOT));
  });

  it('while none can be set at all: put back, or taken off', () => {
    const next = { monthly: 1600, yearly: 16_000 };
    const was = planHeld(next, plan({ ready: false }));
    expect([was.text, was.act]).toEqual([
      'The monthly price can’t be changed from here yet. It is £15 a month and £150 a year now.',
      'Put it back',
    ]);
    expect(mended(was, next)).toEqual(price(SOLD));
    // What it was sold for once is no way back while none can be set.
    const never = planHeld(next, plan({ now: NOT, last: SOLD, ready: false }));
    expect(never.act).toBe('Take that price off');
    expect(mended(never, next)).toEqual(price(NOT));
  });
});

describe('taken away', () => {
  it('says that they stay, pay on, and get no email', () => {
    expect(planOff({ monthly: 12, yearly: 5 })).toBe(
      '17 people pay by the month or the year now. They keep the portal, and go on paying until they stop. They get no email.'
    );
    expect(planOff({ monthly: 0, yearly: 1 })).toBe(
      'One person pays by the month or the year now. They keep the portal, and go on paying until they stop. They get no email.'
    );
    expect(planOff({ monthly: 0, yearly: 0 })).toBe('');
  });
});
