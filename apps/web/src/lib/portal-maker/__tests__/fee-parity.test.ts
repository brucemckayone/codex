/**
 * The maker says what a price brings in before anybody has paid it. The sale,
 * once and by the month, splits it with `@codex/purchase`'s own two steps. A
 * change on one side alone would make a promise of the other.
 */
import {
  applyMinPlatformFeeFloor,
  calculateRevenueSplit,
} from '@codex/purchase';
import type { PortalFee } from '@codex/shared-types';
import { describe, expect, it } from 'vitest';
import { keptOf } from '../price';

const PRICES = [
  100, 101, 199, 200, 249, 250, 251, 333, 499, 999, 1001, 1200, 1999, 4990,
  5000, 12_345, 74_800, 89_999, 9_999_999, 10_000_000,
];
const FEES: Record<string, PortalFee> = {
  'as it is by default, where 25p stops at £2.50': { percent: 1000, least: 25 },
  'of an odd percentage': { percent: 1275, least: 50 },
  'with no least amount': { percent: 999, least: 0 },
  'whose least amount is more than some prices': { percent: 500, least: 250 },
  'of nothing': { percent: 0, least: 0 },
};

describe('what is kept of a price', () => {
  it.each(
    Object.entries(FEES)
  )('is what the sale keeps, for a fee %s', (_, fee) => {
    const said = PRICES.map((pence) => keptOf(pence, fee));
    const taken = PRICES.map(
      (pence) =>
        applyMinPlatformFeeFloor(
          pence,
          calculateRevenueSplit(pence, fee.percent, 0),
          fee.least
        ).platformFeeCents
    );
    expect(said).toEqual(taken);
  });

  it('is the least amount up to where the percentage is more', () => {
    const fee = { percent: 1000, least: 25 };
    expect([100, 250, 251].map((pence) => keptOf(pence, fee))).toEqual([
      25, 25, 26,
    ]);
  });
});
