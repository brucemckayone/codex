/**
 * Your plan on Your membership (Codex-4mxee.10.7): the writes it makes, with
 * the subscription remote mocked so nothing reaches Stripe.
 *
 * - Switch to yearly asks for the preview, and Pay sends the preview's own
 *   `prorationDate`, `quote` and `newRecurringAmountCents` back unchanged.
 * - A stale refusal asks again and says the price moved; it never pays twice
 *   on the old figures.
 * - A preview that could not be read offers Try again, and no confirm.
 * - Cancel says what you keep, cancels, and its toast's Undo keeps it.
 * - While a payment is due there is no Switch to yearly.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { MemberPlan } from '$lib/membership/plan';
import { planOf } from '$lib/membership/plan';
import type { CurrentSubscription, SubscriptionTier } from '$lib/types';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const remote = vi.hoisted(() => ({
  previewSubscriptionTierChange: vi.fn(),
  changeSubscriptionTier: vi.fn(),
  cancelSubscription: vi.fn(),
  reactivateSubscription: vi.fn(),
  keepCurrentPlan: vi.fn(),
}));
vi.mock('$lib/remote/subscription.remote', () => remote);

const toasts = vi.hoisted(() => ({
  add: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock('$lib/components/ui/Toast', () => ({ toast: toasts }));

import MembershipPlan from './MembershipPlan.svelte';

const ORG = 'org-1';
const CIRCLE = {
  id: 'tier-circle',
  name: 'Circle',
  priceMonthly: 499,
  priceAnnual: 5030,
  sortOrder: 1,
} as SubscriptionTier;

function current(over: Partial<CurrentSubscription> = {}): CurrentSubscription {
  return {
    status: 'active',
    billingInterval: 'month',
    amountCents: 499,
    cancelAtPeriodEnd: false,
    currentPeriodEnd: '2026-12-14T10:00:00.000Z',
    pendingTierChange: null,
    tier: { ...CIRCLE },
    ...over,
  } as CurrentSubscription;
}
const member = (over: Partial<CurrentSubscription> = {}) =>
  planOf({ current: current(over), tiers: [CIRCLE] }) as MemberPlan;

const PREVIEW = {
  amountDueCents: 4814,
  prorationLineItems: [],
  newRecurringAmountCents: 5030,
  newRecurringInterval: 'year' as const,
  prorationDate: 1797379200,
  takesEffect: 'now' as const,
  nextBillAt: '2027-12-16T10:00:00.000Z',
  quote: 'quote_1',
};

const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await Promise.resolve();
    flushSync();
  }
};
const button = (words: RegExp) =>
  [...document.body.querySelectorAll('button')].find((b) =>
    words.test((b.textContent ?? '').trim())
  ) ?? null;
async function press(words: RegExp) {
  const b = button(words);
  expect(b, `a button saying ${words}`).not.toBeNull();
  b?.click();
  await settle();
}

describe('MembershipPlan', () => {
  let component: ReturnType<typeof mount> | null = null;
  const onplan = vi.fn();
  const onpaid = vi.fn();

  function show(plan: MemberPlan) {
    component = mount(MembershipPlan, {
      target: document.body,
      props: {
        plan,
        tiers: [CIRCLE],
        orgId: ORG,
        orgName: 'MARROW',
        retryAt: null,
        boughtTitles: [],
        choose: null,
        onplan,
        onpaid,
        reread: vi.fn(async () => true),
      },
    });
    flushSync();
  }

  beforeEach(() => {
    for (const fn of Object.values(remote)) fn.mockReset();
    for (const fn of Object.values(toasts)) fn.mockReset();
    onplan.mockReset();
    onpaid.mockReset();
  });
  afterEach(() => {
    if (component) unmount(component);
    component = null;
    document.body.innerHTML = '';
  });

  test('while a payment is out Not now waits with it, and what was paid for is handed on', async () => {
    remote.previewSubscriptionTierChange.mockResolvedValue({
      success: true,
      data: PREVIEW,
    });
    let land: (answer: unknown) => void = () => {};
    remote.changeSubscriptionTier.mockReturnValue(
      new Promise((done) => {
        land = done;
      })
    );
    show(member());
    await press(/^Switch to yearly$/);
    await press(/^Pay £48\.14 and move to yearly$/);
    expect((button(/^Not now$/) as HTMLButtonElement).disabled).toBe(true);
    await press(/^Not now$/);
    const moved = current({ billingInterval: 'year', amountCents: 5030 });
    land({ success: true, data: moved });
    await settle();
    expect(onplan).toHaveBeenCalledExactlyOnceWith(moved);
    expect(onpaid).toHaveBeenCalledTimes(1);
  });

  test('Switch to yearly previews, and Pay sends the preview back unchanged', async () => {
    remote.previewSubscriptionTierChange.mockResolvedValue({
      success: true,
      data: PREVIEW,
    });
    const moved = current({ billingInterval: 'year', amountCents: 5030 });
    remote.changeSubscriptionTier.mockResolvedValue({
      success: true,
      data: moved,
    });
    show(member());

    await press(/^Switch to yearly$/);
    expect(remote.previewSubscriptionTierChange).toHaveBeenCalledWith({
      organizationId: ORG,
      newTierId: 'tier-circle',
      billingInterval: 'year',
    });

    await press(/^Pay £48\.14 and move to yearly$/);
    expect(remote.changeSubscriptionTier).toHaveBeenCalledTimes(1);
    expect(remote.changeSubscriptionTier).toHaveBeenCalledWith({
      organizationId: ORG,
      newTierId: 'tier-circle',
      billingInterval: 'year',
      prorationDate: PREVIEW.prorationDate,
      newRecurringAmountCents: PREVIEW.newRecurringAmountCents,
      quote: PREVIEW.quote,
    });
    expect(onplan).toHaveBeenCalledWith(moved);
    // Paid today: the page reads its receipts again.
    expect(onpaid).toHaveBeenCalledTimes(1);
    // Money moved: the receipt is the record, so no Undo.
    expect(toasts.success).toHaveBeenCalledTimes(1);
    expect(toasts.add).not.toHaveBeenCalled();
  });

  test('a stale preview is asked again, says the price moved, and pays only on the new figures', async () => {
    const fresh = {
      ...PREVIEW,
      amountDueCents: 4900,
      prorationDate: PREVIEW.prorationDate + 60,
      quote: 'quote_2',
    };
    remote.previewSubscriptionTierChange
      .mockResolvedValueOnce({ success: true, data: PREVIEW })
      .mockResolvedValueOnce({ success: true, data: fresh });
    remote.changeSubscriptionTier.mockResolvedValueOnce({
      success: false,
      code: 'TIER_CHANGE_PREVIEW_EXPIRED',
      status: 409,
    });
    show(member());

    await press(/^Switch to yearly$/);
    await press(/^Pay £48\.14 and move to yearly$/);

    expect(remote.previewSubscriptionTierChange).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain(
      'The price moved since you looked.'
    );
    expect(button(/^Pay £49\.00 and move to yearly$/)).not.toBeNull();
    expect(remote.changeSubscriptionTier).toHaveBeenCalledTimes(1);
    expect(onplan).not.toHaveBeenCalled();
  });

  test('a preview that could not be read offers Try again and no confirm', async () => {
    remote.previewSubscriptionTierChange
      .mockResolvedValueOnce({
        success: false,
        code: 'INTERNAL_ERROR',
        status: 500,
      })
      .mockResolvedValueOnce({ success: true, data: PREVIEW });
    show(member());

    await press(/^Switch to yearly$/);
    expect(document.body.textContent).toContain(
      'We could not work out the price.'
    );
    expect(button(/^Pay/)).toBeNull();
    expect(button(/^Paying$/)).toBeNull();

    await press(/^Try again$/);
    expect(button(/^Pay £48\.14 and move to yearly$/)).not.toBeNull();
    expect(remote.changeSubscriptionTier).not.toHaveBeenCalled();
  });

  test('Cancel says what you keep, cancels, and Undo keeps the membership', async () => {
    const ending = current({ cancelAtPeriodEnd: true });
    remote.cancelSubscription.mockResolvedValue({
      success: true,
      data: ending,
    });
    remote.reactivateSubscription.mockResolvedValue({
      success: true,
      data: current(),
    });
    show(member());

    await press(/^Cancel$/);
    expect(document.body.textContent).toContain('If you cancel now:');
    await press(/^Cancel on /);
    expect(remote.cancelSubscription).toHaveBeenCalledWith({
      organizationId: ORG,
    });
    expect(onplan).toHaveBeenCalledWith(ending);
    expect(onpaid).not.toHaveBeenCalled();

    const undo = toasts.add.mock.calls[0]?.[0]?.action;
    expect(undo?.label).toBe('Undo');
    undo?.onPress();
    await settle();
    expect(remote.reactivateSubscription).toHaveBeenCalledWith({
      organizationId: ORG,
    });
  });

  test('while a payment is due Cancel ends it now, and hands on that they have none', async () => {
    remote.cancelSubscription.mockResolvedValue({ success: true, data: null });
    show(member({ status: 'past_due' }));

    await press(/^Cancel$/);
    expect(document.body.textContent).toContain(
      'The payment that is due is dropped'
    );
    expect(document.body.textContent).not.toContain('stays open until');
    expect(button(/^Cancel on /)).toBeNull();
    await press(/^End it now$/);
    expect(onplan).toHaveBeenCalledExactlyOnceWith(null);
    // Nothing is left to undo.
    expect(toasts.add.mock.calls).toEqual([
      [
        {
          title: 'Your membership has ended. You are not charged again.',
          variant: 'neutral',
        },
      ],
    ]);
  });

  test('a paused one left behind the one that ended is no membership either', async () => {
    const behind = current({ status: 'paused' });
    remote.cancelSubscription.mockResolvedValue({
      success: true,
      data: behind,
    });
    show(member({ status: 'past_due' }));
    await press(/^Cancel$/);
    await press(/^End it now$/);
    expect(onplan).toHaveBeenCalledExactlyOnceWith(behind);
    expect(toasts.add.mock.calls[0]?.[0]?.title).toContain('has ended');
  });

  test('while a payment is due there is no Switch to yearly', () => {
    show(member({ status: 'past_due' }));
    expect(document.body.textContent).toContain('A payment is due.');
    expect(button(/^Switch to yearly$/)).toBeNull();
  });
});
