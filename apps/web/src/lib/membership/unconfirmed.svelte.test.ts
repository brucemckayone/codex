/**
 * What is said of a write that did not come back as done, for a membership and
 * for a portal's own plan. A refusal changes nothing, and says so. No answer is
 * not a refusal: the worker may have acted, so the plan is read again, and it
 * is said that it could not be confirmed. Every remote is a double.
 */
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentSubscription, UserCourseSubscription } from '$lib/types';
import * as m from '$paraglide/messages';

const remote = vi.hoisted(() => ({
  cancelSubscription: vi.fn(),
  reactivateSubscription: vi.fn(),
  keepCurrentPlan: vi.fn(),
  previewSubscriptionTierChange: vi.fn(),
  changeSubscriptionTier: vi.fn(),
  cancelCourseSubscription: vi.fn(),
  reactivateCourseSubscription: vi.fn(),
  keepCoursePlanBilling: vi.fn(),
  previewCoursePlanBillingChange: vi.fn(),
  changeCoursePlanBilling: vi.fn(),
}));
vi.mock('$lib/remote/subscription.remote', () => remote);
const toasts = vi.hoisted(() => ({
  add: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock('$lib/components/ui/Toast', () => ({ toast: toasts }));

import { createHeld } from './held.svelte';
import { type MemberPlan, planOf } from './plan';
import { createPortalPlans } from './portal-plans.svelte';

const TIER = {
  id: 'soul',
  name: 'Soul Path',
  priceMonthly: 1500,
  priceAnnual: 15000,
};
const MEMBER = planOf({
  current: {
    id: 'sub-1',
    status: 'active',
    billingInterval: 'month',
    amountCents: 1500,
    cancelAtPeriodEnd: false,
    currentPeriodEnd: '2031-01-14T10:00:00.000Z',
    pendingTierChange: null,
    tier: TIER,
  } as unknown as CurrentSubscription,
  tiers: [TIER] as never,
}) as MemberPlan;
const PORTAL = {
  id: 'cs-1',
  status: 'active',
  billingInterval: 'month',
  amountCents: 800,
  currentPeriodEnd: '2031-01-30T18:00:00.000Z',
  cancelAtPeriodEnd: false,
  sellsBoth: true,
  course: { id: 'c1', title: 'Bone Deep', slug: 'bone-deep', offSale: false },
} as unknown as UserCourseSubscription;
const PREVIEW = {
  amountDueCents: 14250,
  newRecurringAmountCents: 15000,
  newRecurringInterval: 'year',
  prorationDate: 1926000000,
  takesEffect: 'now',
};

const reread = vi.fn<() => Promise<boolean>>();
const onpaid = vi.fn();
const onplan = vi.fn();
let stop: () => void = () => {};
function made<T>(make: () => T): T {
  let it!: T;
  stop = $effect.root(() => {
    it = make();
  });
  flushSync();
  return it;
}
const membership = () =>
  made(() =>
    createHeld({
      plan: () => MEMBER,
      tiers: () => [TIER] as never,
      orgId: () => 'org-1',
      choose: () => null,
      onplan,
      onpaid,
      reread,
    })
  );
const portals = () =>
  made(() =>
    createPortalPlans({
      plans: () => [PORTAL],
      orgId: () => 'org-1',
      onpaid,
      reread,
    })
  );

/** Each write: its command, how it is pressed, and what it had open. */
const WRITES = [
  [
    'a membership: cancel',
    'cancelSubscription',
    () => {
      const held = membership();
      held.toggle('cancel');
      return {
        press: held.cancel,
        busy: () => !!held.busy,
        open: () => !!held.open,
      };
    },
  ],
  [
    'a membership: keep',
    'reactivateSubscription',
    () => {
      const held = membership();
      return { press: held.keep, busy: () => !!held.busy, open: () => false };
    },
  ],
  [
    'a membership: stay on the year',
    'keepCurrentPlan',
    () => {
      const held = membership();
      return { press: held.stay, busy: () => !!held.busy, open: () => false };
    },
  ],
  [
    'a portal’s plan: cancel',
    'cancelCourseSubscription',
    () => {
      const held = portals();
      held.toggle(PORTAL, 'cancel');
      return {
        press: () => held.cancel(PORTAL),
        busy: () => !!held.busy,
        open: () => !!held.openOf(PORTAL),
      };
    },
  ],
  [
    'a portal’s plan: keep',
    'reactivateCourseSubscription',
    () => {
      const held = portals();
      return {
        press: () => held.keep(PORTAL),
        busy: () => !!held.busy,
        open: () => false,
      };
    },
  ],
  [
    'a portal’s plan: stay on the year',
    'keepCoursePlanBilling',
    () => {
      const held = portals();
      return {
        press: () => held.stay(PORTAL),
        busy: () => !!held.busy,
        open: () => false,
      };
    },
  ],
] as const;

const DROPPED = () => Promise.reject(new Error('Failed to fetch'));
/** As `toCommandFailure` hands on what had no answer behind it. */
const NO_CODE = () =>
  Promise.resolve({
    success: false,
    code: undefined,
    detailsCode: undefined,
    message: 'An unexpected error occurred',
    status: 500,
  });

/** The worker broke: it may be after Stripe had acted, and before our own row was written. */
const BROKE = () =>
  Promise.resolve({
    success: false,
    code: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred',
    status: 500,
  });
const NOBODY = [
  ['the line drops', DROPPED],
  ['what came back could not be read', NO_CODE],
  ['the server broke on it', BROKE],
] as const;

beforeEach(() => {
  for (const fn of [
    ...Object.values(remote),
    ...Object.values(toasts),
    reread,
    onpaid,
    onplan,
  ])
    fn.mockReset();
  reread.mockResolvedValue(true);
});
afterEach(() => stop());

describe.each(WRITES)('%s', (_, command, make) => {
  it.each(
    NOBODY
  )('when %s it is not said that nothing changed: the plan is read again', async (__, answer) => {
    remote[command].mockImplementation(answer);
    let answered: (read: boolean) => void = () => {};
    reread.mockReturnValue(
      new Promise((done) => {
        answered = done;
      })
    );
    const it = make();
    const pressed = it.press();
    await vi.waitFor(() => expect(reread).toHaveBeenCalledTimes(1));
    // Until it is known, it cannot be pressed once more, and nothing is said.
    expect(it.busy()).toBe(true);
    expect(toasts.error).not.toHaveBeenCalled();
    answered(true);
    await pressed;
    expect(toasts.error.mock.calls).toEqual([
      [m.pricing_refusal_change_unconfirmed()],
    ]);
    expect(it.busy()).toBe(false);
    expect(it.open()).toBe(false);
    expect(onplan).not.toHaveBeenCalled();
  });

  it('when the plan cannot be read again either, it asks for a reload', async () => {
    remote[command].mockImplementation(DROPPED);
    reread.mockResolvedValue(false);
    const it = make();
    await it.press();
    expect(toasts.error.mock.calls).toEqual([
      [m.pricing_refusal_change_unconfirmed_reload()],
    ]);
    expect(it.busy()).toBe(false);
  });

  it.each([
    ['CONFLICT', 409],
    ['PAYMENT_REQUIRED', 402],
  ])('refused with a reason (%s), nothing has changed, and nothing is read again', async (code, status) => {
    remote[command].mockResolvedValue({ success: false, code, status });
    const it = make();
    await it.press();
    expect(toasts.error.mock.calls).toEqual([[m.membership_refused()]]);
    expect(reread).not.toHaveBeenCalled();
    expect(it.busy()).toBe(false);
  });
});

describe.each([
  [
    'a membership',
    'previewSubscriptionTierChange',
    'changeSubscriptionTier',
    () => {
      const held = membership();
      return { change: held.change, choose: async () => held.switchToYearly() };
    },
  ],
  [
    'a portal’s plan',
    'previewCoursePlanBillingChange',
    'changeCoursePlanBilling',
    () => {
      const held = portals();
      const target = {
        id: 'cs-1:year',
        plan: PORTAL,
        interval: 'year' as const,
      };
      return {
        change: held.change,
        choose: () => held.change.choose(target),
      };
    },
  ],
] as const)('%s, moved to the year', (_, preview, command, make) => {
  it('declined, it is a refusal with its own words, and nothing is read again', async () => {
    remote[preview].mockResolvedValue({ success: true, data: PREVIEW });
    remote[command].mockResolvedValue({
      success: false,
      code: 'PAYMENT_REQUIRED',
      status: 402,
    });
    const { change, choose } = make();
    await choose();
    await vi.waitFor(() => expect(change.phase).toBe('ready'));
    await change.confirm();
    expect(change.refusal).toBe('declined');
    expect(reread).not.toHaveBeenCalled();
    expect(toasts.error).not.toHaveBeenCalled();
  });

  it.each(
    NOBODY
  )('when %s it may have been paid: read again, its receipt too, and no second Pay', async (__, answer) => {
    remote[preview].mockResolvedValue({ success: true, data: PREVIEW });
    remote[command].mockImplementation(answer);
    const { change, choose } = make();
    await choose();
    await vi.waitFor(() => expect(change.phase).toBe('ready'));
    await change.confirm();
    expect(reread).toHaveBeenCalledTimes(1);
    expect(onpaid).toHaveBeenCalledTimes(1);
    expect(toasts.error.mock.calls).toEqual([
      [m.pricing_refusal_change_unconfirmed()],
    ]);
    expect(change.phase).toBe('idle');
    expect(change.refusal).toBeNull();
    await change.confirm();
    expect(remote[command]).toHaveBeenCalledTimes(1);
  });
});
