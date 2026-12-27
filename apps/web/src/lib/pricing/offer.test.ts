import { describe, expect, it } from 'vitest';
import type { SubscriptionTier } from '$lib/types';
import {
  maxAnnualSavings,
  recommendedOf,
  runtimeLabel,
  runtimeOf,
  savingsPercent,
  signInToSubscribe,
  tierPrice,
} from './offer';

const tier = (
  id: string,
  more: Partial<SubscriptionTier> = {}
): SubscriptionTier =>
  ({
    id,
    name: id,
    priceMonthly: 1000,
    priceAnnual: 9600,
    sortOrder: 0,
    isRecommended: false,
    ...more,
  }) as SubscriptionTier;

describe('what a plan costs', () => {
  it('is its price for the billing that is chosen', () => {
    expect(tierPrice(tier('a'), 'month')).toBe(1000);
    expect(tierPrice(tier('a'), 'year')).toBe(9600);
  });

  it('saves by the year in whole percent, and nothing where it is free by the month', () => {
    expect(savingsPercent(tier('a'))).toBe(20);
    expect(savingsPercent(tier('a', { priceMonthly: 0 }))).toBe(0);
  });

  it('never says a saving that is a loss', () => {
    const dearer = tier('a', { priceAnnual: 15000 });
    expect(savingsPercent(dearer)).toBe(-25);
    expect(maxAnnualSavings([dearer])).toBe(0);
    expect(maxAnnualSavings([dearer, tier('b')])).toBe(20);
    expect(maxAnnualSavings([])).toBe(0);
  });
});

describe('the recommended plan', () => {
  it('is the one its creator chose', () => {
    // Neither the middle one nor the first.
    const chosen = tier('c', { isRecommended: true, sortOrder: 9 });
    expect(recommendedOf([tier('a'), tier('b'), chosen])?.id).toBe('c');
  });

  it('is else the middle one, in their order and not the list’s', () => {
    const list = [
      tier('third', { sortOrder: 3 }),
      tier('first', { sortOrder: 1 }),
      tier('second', { sortOrder: 2 }),
    ];
    expect(recommendedOf(list)?.id).toBe('second');
    expect(list.map((one) => one.id)).toEqual(['third', 'first', 'second']);
    expect(recommendedOf([])).toBeNull();
  });
});

describe('back from signing in', () => {
  const backFrom = (address: string) => {
    const url = new URL(
      signInToSubscribe(new URL(address, 'http://t'), 'a&b', 'year'),
      'http://t'
    );
    expect(url.pathname).toBe('/login');
    return new URL(url.searchParams.get('redirect') ?? '', 'http://t');
  };

  it('is to the same plan and billing', () => {
    const back = backFrom('/pricing');
    expect(back.pathname).toBe('/pricing');
    expect([...back.searchParams]).toEqual([
      ['tierId', 'a&b'],
      ['billingInterval', 'year'],
    ]);
  });

  it('keeps the piece they came from, and nothing else of the address', () => {
    const back = backFrom(
      '/pricing?for=salt%26roads&tierId=other&billingInterval=month&x=1'
    );
    expect([...back.searchParams]).toEqual([
      ['tierId', 'a&b'],
      ['billingInterval', 'year'],
      ['for', 'salt&roads'],
    ]);
  });
});

describe('the length of everything', () => {
  it.each([
    [55 * 60, '55', 'minutes', 'Minutes'],
    [20, '1', 'minutes', 'Minute'],
    [3600, '1', 'hours', 'Hour'],
    [5400, '1.5', 'hours', 'Hours'],
    [7200, '2', 'hours', 'Hours'],
  ] as const)('of %d seconds is %s %s', (seconds, value, unit, label) => {
    const runtime = runtimeOf(seconds);
    expect(runtime).toEqual({ value, unit });
    expect(runtimeLabel(runtime)).toBe(label);
  });
});
