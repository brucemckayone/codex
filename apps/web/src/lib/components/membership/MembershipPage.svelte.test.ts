/**
 * Your membership, today's page over what both looks share
 * (`$lib/membership/opened.svelte`): each read has three answers and is asked
 * again by itself, every failed payment is said once, two cards are two rows,
 * and the receipts are one list. Every remote is a double: nothing reaches
 * Stripe.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { MembershipPageData } from '$lib/server/membership-page';
import type { CurrentSubscription, SubscriptionTier } from '$lib/types';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const subscription = vi.hoisted(() => ({
  getCurrentSubscription: vi.fn(),
  getMembershipCards: vi.fn(),
  listMembershipInvoices: vi.fn(),
  listOrgCoursePlans: vi.fn(),
  previewSubscriptionTierChange: vi.fn(),
  changeSubscriptionTier: vi.fn(),
  cancelSubscription: vi.fn(),
  reactivateSubscription: vi.fn(),
  keepCurrentPlan: vi.fn(),
  previewCoursePlanBillingChange: vi.fn(),
  changeCoursePlanBilling: vi.fn(),
  cancelCourseSubscription: vi.fn(),
  reactivateCourseSubscription: vi.fn(),
  keepCoursePlanBilling: vi.fn(),
}));
vi.mock('$lib/remote/subscription.remote', () => subscription);
const account = vi.hoisted(() => ({
  listOrgPurchases: vi.fn(),
  getPurchaseReceipt: vi.fn(),
  openBillingPortal: vi.fn(),
}));
vi.mock('$lib/remote/account.remote', () => account);
const toasts = vi.hoisted(() => ({
  add: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock('$lib/components/ui/Toast', () => ({ toast: toasts }));
vi.mock('$app/state', () => ({
  page: { url: new URL('http://space.test/membership') },
}));

const MembershipPage = (await import('./MembershipPage.svelte')).default;

const SOUL = {
  id: 'soul',
  name: 'Soul Path',
  priceMonthly: 1500,
  priceAnnual: 15000,
  sortOrder: 1,
} as SubscriptionTier;
const current = (over: Partial<CurrentSubscription> = {}) =>
  ({
    id: 'sub-1',
    status: 'active',
    billingInterval: 'month',
    amountCents: 1500,
    cancelAtPeriodEnd: false,
    currentPeriodEnd: '2031-01-14T10:00:00.000Z',
    pendingTierChange: null,
    tier: SOUL,
    ...over,
  }) as CurrentSubscription;
const card = (last4: string, over = {}) => ({
  kind: 'membership',
  id: 'sub-1',
  planName: 'Soul Path',
  status: 'active',
  nextAttempt: null,
  card: { brand: 'visa', last4, expMonth: 8, expYear: 2031 },
  ...over,
});
const invoice = (id: string, day: number, over = {}) => ({
  id,
  kind: 'membership',
  planName: 'Soul Path',
  amountCents: 1500,
  status: 'paid',
  createdAt: `2030-12-${String(day).padStart(2, '0')}T10:00:00.000Z`,
  paidAt: null,
  receiptUrl: `https://invoice.stripe.com/${id}`,
  ...over,
});
const bought = {
  id: 'buy-1',
  kind: 'content',
  status: 'completed',
  contentTitle: 'Ceremonial Cacao',
  amountCents: 1999,
  createdAt: '2030-12-10T10:00:00.000Z',
};

let component: ReturnType<typeof mount> | null = null;
const settle = async () => {
  for (let i = 0; i < 12; i++) {
    await Promise.resolve();
    flushSync();
  }
};
async function show(held: CurrentSubscription | null, over = {}) {
  component = mount(MembershipPage, {
    target: document.body,
    props: {
      data: {
        plan: { ok: true, value: { current: held, tiers: [SOUL] } },
        looks: Promise.resolve({ ok: true, value: [] }),
        choose: null,
        ...over,
      } as MembershipPageData & { choose: null },
      orgId: 'org-1',
      orgName: 'MARROW',
    },
  });
  flushSync();
  await settle();
}
const said = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
const buttons = (words: RegExp) =>
  [...document.body.querySelectorAll('button')].filter((b) =>
    words.test((b.textContent ?? '').trim())
  );
async function press(words: RegExp) {
  const [b] = buttons(words);
  expect(b, `a button saying ${words}`).toBeDefined();
  b?.click();
  await settle();
}

beforeEach(() => {
  for (const fn of [
    ...Object.values(subscription),
    ...Object.values(account),
    ...Object.values(toasts),
  ])
    fn.mockReset();
  subscription.getMembershipCards.mockResolvedValue([card('4242')]);
  subscription.listMembershipInvoices.mockResolvedValue({
    items: [],
    nextCursor: null,
  });
  subscription.listOrgCoursePlans.mockResolvedValue([]);
  account.listOrgPurchases.mockResolvedValue([]);
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

test('a cancel that got no answer and was done all the same is read again, and shown', async () => {
  subscription.cancelSubscription.mockRejectedValue(new Error('down'));
  subscription.getCurrentSubscription.mockResolvedValue(
    current({ cancelAtPeriodEnd: true })
  );
  await show(current());
  expect(document.body.querySelector('[data-standing="ends"]')).toBeNull();
  await press(/^Cancel$/);
  await press(/^Cancel on /);
  expect(subscription.getCurrentSubscription).toHaveBeenCalledWith('org-1');
  expect(toasts.error).toHaveBeenCalledExactlyOnceWith(
    "We couldn't confirm the change. We've refreshed the page to show your current plan."
  );
  expect(document.body.querySelector('[data-standing="ends"]')).not.toBeNull();
});

describe('what is read once the page is drawn', () => {
  test('a card that was not read says so, and is asked for again by itself', async () => {
    subscription.getMembershipCards.mockRejectedValueOnce(new Error('down'));
    await show(current());
    expect(said()).toContain('We could not show your card.');
    await press(/^Try again$/);
    expect(said()).toContain('Visa ending 4242');
    expect(subscription.getMembershipCards).toHaveBeenCalledTimes(2);
    expect(subscription.listMembershipInvoices).toHaveBeenCalledTimes(1);
  });

  test('two cards are two rows, each saying what it pays for', async () => {
    subscription.getMembershipCards.mockResolvedValue([
      card('4242'),
      card('4242', { kind: 'course', id: 'cs-1', planName: 'Bone Deep' }),
      card('4444', { kind: 'course', id: 'cs-2', planName: 'Skin' }),
    ]);
    await show(current());
    expect(document.body.querySelectorAll('[data-row="card"]')).toHaveLength(2);
    expect(said()).toContain('Pays for Soul Path, Bone Deep.');
    expect(said()).toContain('Pays for Skin.');
  });

  test('receipts not read say so, never that there are none', async () => {
    account.listOrgPurchases.mockRejectedValueOnce(new Error('down'));
    await show(current());
    expect(said()).toContain('We could not load your receipts.');
    expect(said()).not.toContain('No receipts yet.');
    await press(/^Try again$/);
    expect(said()).toContain('No receipts yet.');
  });

  test('payments and what was bought are one list, newest first; more are asked for once pressed', async () => {
    subscription.listMembershipInvoices
      .mockResolvedValueOnce({
        items: [invoice('in-2', 12), invoice('in-1', 5)],
        nextCursor: 'next',
      })
      .mockResolvedValueOnce({
        items: [invoice('in-0', 1, { status: 'open' })],
        nextCursor: null,
      });
    account.listOrgPurchases.mockResolvedValue([bought]);
    await show(current());
    const rows = () =>
      [...document.body.querySelectorAll('.mem-rc')].map(
        (row) => row.querySelector('b')?.textContent
      );
    expect(rows()).toEqual(['Soul Path', 'Ceremonial Cacao', 'Soul Path']);
    await press(/^Show all$/);
    expect(rows()).toHaveLength(4);
    expect(said()).toContain('Did not go through');
  });
});

describe('a payment that failed', () => {
  test('is said once, with the day it is tried again, and leads to Stripe’s page', async () => {
    subscription.getMembershipCards.mockResolvedValue([
      card('4242', {
        status: 'past_due',
        nextAttempt: '2031-01-20T10:00:00.000Z',
      }),
    ]);
    account.openBillingPortal.mockRejectedValue(new Error('down'));
    await show(current({ status: 'past_due' }));
    expect(document.body.querySelectorAll('.mem-banner')).toHaveLength(1);
    expect(said()).toContain('Your payment of £15.00 did not go through.');
    expect(said()).toContain('20 January 2031');
    expect(said()).toContain('Your bank turned down the last payment.');
    await press(/^Change card$/);
    expect(account.openBillingPortal).toHaveBeenCalledWith({
      returnUrl: 'http://space.test/membership',
    });
    // It did not open: said, and it can be pressed again.
    expect(toasts.error).toHaveBeenCalledTimes(1);
    expect(buttons(/^Change card$/)[0]?.disabled).toBe(false);
  });
});

test('a write’s answer is the plan from then on', async () => {
  subscription.cancelSubscription.mockResolvedValue({
    success: true,
    data: current({ cancelAtPeriodEnd: true }),
  });
  await show(current());
  await press(/^Cancel$/);
  await press(/^Cancel on /);
  expect(said()).toContain('Soul Path, until 14 January 2031.');
  expect(buttons(/^Keep my membership$/)).toHaveLength(1);
});

test('the plan was not read: it says so, and offers nobody a membership', async () => {
  await show(null, { plan: { ok: false } });
  expect(said()).toContain('We could not load your plan.');
  expect(said()).not.toContain('Become a member');
  // The rest of the page was read, and stands.
  expect(said()).toContain('No receipts yet.');
});
