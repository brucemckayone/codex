/**
 * What is paid back of a plan that ends early, in the plan's own worked
 * amounts: a space closed on 10 January 2027 at noon.
 */
import { describe, expect, it } from 'vitest';
import { unusedOf } from '../unused-days';

const at = (iso: string) => Date.parse(iso) / 1000;
const NOON = at('2027-01-10T12:00:00Z');
const MONTH = ['2026-12-28T09:00:00Z', '2027-01-28T09:00:00Z'] as const;
const MOVED = ['2027-01-08T09:00:00Z', '2027-01-28T09:00:00Z'] as const;

type Line = readonly [cents: number, start: string, end: string];
const bill = (
  paidCents: number,
  lines: readonly Line[],
  refundedCents = 0
) => ({
  paidCents,
  refundedCents,
  lines: lines.map(([amountCents, start, end]) => ({
    amountCents,
    start: at(start),
    end: at(end),
  })),
});

describe('unusedOf', () => {
  it.each([
    [
      '£10 a month, 18 of 31 days left',
      bill(1000, [[1000, ...MONTH]]),
      581,
      18,
    ],
    [
      '£100 a year, 50 of 365 days left',
      bill(10000, [[10000, '2026-03-01T09:00:00Z', '2027-03-01T09:00:00Z']]),
      1370,
      50,
    ],
    [
      'joined that morning: all of it',
      bill(1000, [[1000, '2027-01-10T11:00:00Z', '2027-02-10T11:00:00Z']]),
      1000,
      31,
    ],
    ['moved up: the £5 month', bill(500, [[500, ...MONTH]]), 291, 18],
    [
      'moved up: what the move cost, for its own days',
      bill(323, [
        [-323, ...MOVED],
        [646, ...MOVED],
      ]),
      291,
      18,
    ],
    ['credit paid £4 of it', bill(600, [[1000, ...MONTH]]), 349, 18],
    ['credit paid all of it', bill(0, [[1000, ...MONTH]]), 0, 18],
    ['a discount of half', bill(500, [[1000, ...MONTH]]), 291, 18],
    [
      '£5 of it was given back before',
      bill(1000, [[1000, ...MONTH]], 500),
      500,
      18,
    ],
    [
      'all of it was given back before',
      bill(1000, [[1000, ...MONTH]], 1000),
      0,
      18,
    ],
    [
      'a period that was over',
      bill(1000, [[1000, '2026-11-28T09:00:00Z', MONTH[0]]]),
      0,
      0,
    ],
    [
      'days of last month on the same bill',
      bill(1300, [
        [300, '2026-12-08T09:00:00Z', MONTH[0]],
        [1000, ...MONTH],
      ]),
      581,
      18,
    ],
  ])('%s', (_, paid, cents, days) => {
    expect(unusedOf(paid, NOON)).toEqual({ cents, days });
  });

  it('a day that has begun counts, and one that is over does not', () => {
    const month = bill(1000, [[1000, ...MONTH]]);
    expect(unusedOf(month, at('2027-01-27T12:00:00Z'))).toEqual({
      cents: 33,
      days: 1,
    });
    expect(unusedOf(month, at(MONTH[1]))).toEqual({ cents: 0, days: 0 });
  });

  // Every length, price, discount and earlier refund: a thousand of each kind.
  it('never pays back more than was paid, payment by payment', () => {
    let seed = 7;
    const upTo = (n: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    };
    for (let i = 0; i < 20000; i++) {
      const start = upTo(1e9);
      const length = (1 + upTo(400)) * 86400 + upTo(7200) - 3600;
      const amountCents = 1 + upTo(50000);
      const paidCents = upTo(amountCents + 1);
      const refundedCents = upTo(paidCents + 1);
      const { cents } = unusedOf(
        {
          paidCents,
          refundedCents,
          lines: [{ amountCents, start, end: start + length }],
        },
        start + upTo(length + 86400)
      );
      expect(Number.isInteger(cents) && cents >= 0).toBe(true);
      expect(cents + refundedCents).toBeLessThanOrEqual(paidCents);
    }
  });
});
