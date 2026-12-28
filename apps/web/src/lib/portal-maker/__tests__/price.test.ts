/** What is typed becomes pence, the yearly price goes with the monthly one, and only what is known is said. */
import { portalDocSchema } from '@codex/validation';
import { describe, expect, it } from 'vitest';
import { blankPortal } from '../blank';
import {
  comesIn,
  faultWords,
  penceOf,
  poundsIn,
  setMonthly,
  TOO_HIGH,
  turnOn,
  worthKnowing,
  yearOf,
} from '../price';

const price = (over = {}) => ({
  once: null,
  monthly: null,
  yearly: null,
  memberships: [],
  ...over,
});

describe('what somebody types', () => {
  it.each([
    ['12', 1200],
    ['12.5', 1250],
    ['12.50', 1250],
    ['12.', 1200],
    ['.5', 50],
    ['£ 1,250', 125_000],
    ['1,250.75', 125_075],
    ['12,50', 1250],
    ['12,5', 1250],
    ['10,000', 1_000_000],
    ['100000', 10_000_000],
    ['', 0],
    ['.', 0],
    ['abc', 0],
    ['12abc', 0],
    ['-5', 0],
    ['1.2.3', 0],
    ['1e9', 0],
    ['100000.01', TOO_HIGH],
    ['99999999999999999999', TOO_HIGH],
  ])('"%s" is %s', (text, pence) => {
    expect(penceOf(text)).toBe(pence);
  });

  it('comes back as it is written, and nothing as nothing', () => {
    expect([1200, 1250, 5, 0, null].map(poundsIn)).toEqual([
      '12',
      '12.50',
      '0.05',
      '',
      '',
    ]);
  });

  it('is never more than the draft can be saved with', () => {
    const doc = blankPortal('Ash');
    doc.price.once = penceOf('100,000') as number;
    setMonthly(doc.price, penceOf('100,000') as number);
    expect(portalDocSchema.safeParse(doc).success).toBe(true);
    doc.price.once += 1;
    expect(portalDocSchema.safeParse(doc).success).toBe(false);
  });
});

describe('the yearly price', () => {
  it('goes with the monthly one, letter by letter, until it is changed', () => {
    const p = price();
    turnOn(p, 'monthly', {});
    expect(p).toMatchObject({ monthly: 1200, yearly: 12_000 });
    for (const text of ['', '1', '15']) setMonthly(p, penceOf(text) as number);
    expect(p).toMatchObject({ monthly: 1500, yearly: 15_000 });
    Object.assign(p, { yearly: 14_000 });
    setMonthly(p, 2000);
    setMonthly(p, 0);
    setMonthly(p, 1800);
    expect(p).toMatchObject({ monthly: 1800, yearly: 14_000 });
  });

  it('is filled in where there was none', () => {
    const p = price({ monthly: 1000 });
    setMonthly(p, 1500);
    expect(p).toMatchObject({ yearly: 15_000 });
    expect(yearOf(5_000_000)).toBe(10_000_000);
  });
});

describe('a way in that is turned on', () => {
  it('is what it was before, else a first price', () => {
    const p = price();
    turnOn(p, 'once', {});
    expect(p.once).toBe(5000);
    turnOn(p, 'once', { once: 74_800 });
    expect(p.once).toBe(74_800);
    // Emptied and turned off, it does not come back as nothing.
    turnOn(p, 'once', { once: 0 });
    expect(p.once).toBe(5000);
    turnOn(p, 'monthly', { monthly: 900, yearly: 9500 });
    expect(p).toMatchObject({ monthly: 900, yearly: 9500 });
  });
});

describe('what is said', () => {
  const fee = { percent: 1000, least: 25 };
  it('of what comes in is the sale less the larger fee', () => {
    expect(comesIn(74_800, fee, 'MARROW')).toBe(
      '£673.20 of each £748 comes to MARROW. We keep £74.80, and pay the card fee out of it.'
    );
    // 10% of £1 is 10p, and the least is 25p.
    expect(comesIn(100, fee, 'MARROW')).toContain('£0.75 of each £1');
    // Our part is rounded up, as the payment does.
    expect(comesIn(1299, fee, 'MARROW')).toContain('£11.69 of each £12.99');
    expect(comesIn(1000, { percent: 500, least: 25 }, 'X')).toContain('£9.50');
  });

  it('is nothing while the fee isn’t known, or the price can’t be sold at', () => {
    expect(comesIn(74_800, null, 'MARROW')).toBe('');
    expect(comesIn(0, fee, 'MARROW')).toBe('');
    expect(comesIn(99, fee, 'MARROW')).toBe('');
    expect(comesIn(null, fee, 'MARROW')).toBe('');
  });

  it('of a wrong price is how far it may go', () => {
    const p = price({ monthly: 500, yearly: 9000 });
    const said = (why: 'over_months' | 'under_month' | 'low') =>
      faultWords({ price: 'yearly', why }, p);
    expect(said('over_months')).toContain('£60 at the most');
    expect(said('under_month')).toContain('£5 at the least');
    expect(said('low')).toBe('£1 at the least.');
  });

  const tier = (name: string, monthly: number) => ({
    id: name,
    name,
    monthly,
    yearly: monthly * 10,
    hidden: false,
  });
  it('to be worth knowing is when a membership makes the other price pointless', () => {
    const both = [tier('Circle', 1800), tier('Member', 499)];
    expect(worthKnowing(price({ once: 74_800 }), both)).toContain(
      'Member opens this for £4.99 a month, and it costs £748 to own.'
    );
    expect(worthKnowing(price({ once: 499 * 24 }), both)).toBe('');
    expect(worthKnowing(price({ monthly: 499 }), both)).toContain(
      'Member gives it with everything else for £4.99'
    );
    expect(worthKnowing(price({ monthly: 498 }), both)).toBe('');
    expect(worthKnowing(price({ once: 74_800 }), [])).toBe('');
  });
});
