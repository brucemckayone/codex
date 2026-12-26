import { describe, expect, test } from 'vitest';
import type { PendingTierChange, SubscriptionTier } from '$lib/types';
import { planState } from './plan-state';

const tier = (id: string, priceMonthly: number, priceAnnual: number) =>
  ({ id, name: id, priceMonthly, priceAnnual }) as SubscriptionTier;

// Pro is dearer than Basic by the month and cheaper by the year.
const basic = tier('basic', 500, 9000);
const pro = tier('pro', 1200, 8000);
const twin = tier('twin', 1200, 8000);
const tiers = [basic, pro, twin];

type Held = Parameters<typeof planState>[2];
const nobody: Held = {
  tierId: null,
  effective: null,
  billingInterval: null,
  moveShown: null,
};
const onPro = (over: Partial<Held> = {}): Held => ({
  tierId: 'pro',
  effective: 'active',
  billingInterval: 'month',
  moveShown: null,
  ...over,
});
const move = (
  tierId: string,
  billingInterval: 'month' | 'year'
): PendingTierChange => ({
  kind: 'plan',
  tierId,
  tierName: tierId,
  amountCents: 500,
  billingInterval,
  effectiveAt: '2027-01-12T00:00:00.000Z',
  laterPrice: null,
});

describe('for somebody with no plan', () => {
  test('every plan can be joined, and none is labelled', () => {
    for (const one of tiers) {
      expect(planState(one, tiers, nobody, 'month')).toEqual({
        current: false,
        label: null,
        move: null,
        act: { kind: 'subscribe' },
        manage: false,
      });
    }
  });
});

describe('the plan they hold', () => {
  test.each([
    ['active', 'active', 'current'],
    ['cancelling', 'cancelling', 'reactivate'],
    ['past_due', 'past_due', 'update-payment'],
    ['paused', 'paused', 'resume'],
  ] as const)('%s', (effective, label, kind) => {
    expect(planState(pro, tiers, onPro({ effective }), 'month')).toEqual({
      current: true,
      label,
      move: null,
      act: { kind },
      manage: true,
    });
  });

  test('on the other billing it offers the switch, and only when active', () => {
    expect(planState(pro, tiers, onPro(), 'year').act.kind).toBe(
      'switch-interval'
    );
    expect(
      planState(pro, tiers, onPro({ effective: 'cancelling' }), 'year').act.kind
    ).toBe('reactivate');
  });

  test('with their billing not read, no switch is offered', () => {
    expect(
      planState(pro, tiers, onPro({ billingInterval: null }), 'year').act.kind
    ).toBe('current');
  });

  test('its billing alone waits: said in place of Current plan', () => {
    const waits = move('pro', 'month');
    const held = onPro({ billingInterval: 'year', moveShown: waits });
    expect(planState(pro, tiers, held, 'month')).toEqual({
      current: true,
      label: 'moving',
      move: waits,
      act: { kind: 'moving' },
      manage: true,
    });
    // On the billing they still have, it is simply theirs.
    expect(planState(pro, tiers, held, 'year')).toMatchObject({
      label: 'active',
      move: null,
      act: { kind: 'current' },
    });
  });
});

describe('another plan', () => {
  test('is up, down or level by its price on the billing shown', () => {
    const way = (one: SubscriptionTier, interval: 'month' | 'year') =>
      planState(one, tiers, onPro(), interval).act;
    expect(way(basic, 'month')).toEqual({ kind: 'switch', way: 'down' });
    expect(way(basic, 'year')).toEqual({ kind: 'switch', way: 'up' });
    expect(way(twin, 'month')).toEqual({ kind: 'switch', way: 'same' });
  });

  test('when theirs is no longer sold, neither up nor down is said', () => {
    expect(planState(basic, [basic], onPro(), 'month').act).toEqual({
      kind: 'switch',
      way: 'same',
    });
  });

  test('waits for Reactivate while theirs is set to cancel', () => {
    expect(
      planState(basic, tiers, onPro({ effective: 'cancelling' }), 'month')
    ).toMatchObject({ act: { kind: 'reactivate-first' }, manage: false });
  });

  test.each([
    'past_due',
    'paused',
  ] as const)('is held back, with Manage plan, while theirs is %s', (effective) => {
    expect(
      planState(basic, tiers, onPro({ effective }), 'month')
    ).toMatchObject({ act: { kind: 'blocked' }, label: null, manage: true });
  });

  test('already chosen: it wears the date, on that billing only', () => {
    const held = onPro({ moveShown: move('basic', 'month') });
    expect(planState(basic, tiers, held, 'month')).toMatchObject({
      label: 'moving',
      act: { kind: 'moving' },
      manage: false,
    });
    expect(planState(basic, tiers, held, 'year')).toMatchObject({
      label: null,
      move: null,
      act: { kind: 'switch' },
    });
  });
});
