/**
 * Portal plans on Your membership (Codex-4mxee.10.7, home-you U2): the writes
 * each plan makes, with the subscription remote mocked so nothing reaches
 * Stripe.
 *
 * - Change, Choose yearly: the preview, then Pay sends the preview's own
 *   `prorationDate`, `quote` and `newRecurringAmountCents` back unchanged,
 *   and the page reads its receipts again (money moved today).
 * - A portal that does not sell the other billing: Change goes from it.
 * - Cancel, then the toast's Undo: the plan is kept.
 * - Keep on a portal no longer on sale says why it cannot be kept.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { UserCourseSubscription } from '$lib/types';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const remote = vi.hoisted(() => ({
  previewCoursePlanBillingChange: vi.fn(),
  changeCoursePlanBilling: vi.fn(),
  cancelCourseSubscription: vi.fn(),
  reactivateCourseSubscription: vi.fn(),
  keepCoursePlanBilling: vi.fn(),
}));
vi.mock('$lib/remote/subscription.remote', () => remote);

const toasts = vi.hoisted(() => ({
  add: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock('$lib/components/ui/Toast', () => ({ toast: toasts }));
vi.mock('$lib/components/ui/PortalWorld/world-colours', () => ({
  coverLights: vi.fn(() => Promise.resolve([])),
  rgbCss: vi.fn(() => 'rgb(0 0 0)'),
}));

import PortalPlans from './PortalPlans.svelte';

const ORG = 'org-1';
function plan(
  over: Partial<UserCourseSubscription> = {}
): UserCourseSubscription {
  return {
    id: 'cs-1',
    status: 'active',
    billingInterval: 'month',
    amountCents: 800,
    currentPeriodEnd: '2026-12-30T18:00:00.000Z',
    cancelAtPeriodEnd: false,
    disputedAt: null,
    waitingBilling: null,
    canReactivate: false,
    sellsBoth: true,
    course: {
      id: 'course-1',
      title: 'The Jade Path',
      slug: 'the-jade-path',
      offSale: false,
    },
    organization: { id: ORG, name: 'MARROW', slug: 'marrow', logoUrl: null },
    ...over,
  } as UserCourseSubscription;
}
const PREVIEW = {
  amountDueCents: 7227,
  prorationLineItems: [],
  newRecurringAmountCents: 8000,
  newRecurringInterval: 'year' as const,
  prorationDate: 1797379200,
  takesEffect: 'now' as const,
  nextBillAt: '2027-12-16T18:00:00.000Z',
  quote: 'quote_plan',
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

describe('PortalPlans', () => {
  let component: ReturnType<typeof mount> | null = null;
  const onpaid = vi.fn();

  function show(plans: UserCourseSubscription[]) {
    component = mount(PortalPlans, {
      target: document.body,
      props: {
        plans,
        looks: [],
        cards: null,
        member: true,
        orgId: ORG,
        onchangecard: vi.fn(),
        onpaid,
        reread: vi.fn(async () => true),
        cardOpening: false,
      },
    });
    flushSync();
  }

  beforeEach(() => {
    for (const fn of Object.values(remote)) fn.mockReset();
    for (const fn of Object.values(toasts)) fn.mockReset();
    onpaid.mockReset();
  });
  afterEach(() => {
    if (component) unmount(component);
    component = null;
    document.body.innerHTML = '';
  });

  test('in dispute: said so with its sign, it can only be stopped, and stopping it is told as it is', async () => {
    const disputed = plan({ disputedAt: '2026-11-01T00:00:00.000Z' });
    remote.cancelCourseSubscription.mockResolvedValue({
      success: true,
      data: { ...disputed, cancelAtPeriodEnd: true, canReactivate: true },
    });
    show([disputed]);
    const card = document.body.querySelector('.mem-pp');
    const status = card?.querySelector('.mem-plan__status');
    expect(status?.textContent).toContain('is being looked into');
    expect(status?.hasAttribute('data-alert')).toBe(true);
    expect(card?.textContent).not.toContain('Renews on');
    expect(card?.querySelector('.mem-pp__opens')).toBeNull();
    expect(card?.querySelectorAll('button')).toHaveLength(1);

    await press(/^Cancel$/);
    expect(document.body.textContent).toContain('It ends on 30 December.');
    expect(document.body.textContent).not.toContain('It stays open until');
    await press(/^Cancel on 30 December$/);
    expect(toasts.add.mock.calls).toEqual([
      [
        {
          title: 'Cancelled. The Jade Path ends on 30 December.',
          variant: 'neutral',
        },
      ],
    ]);
    expect(card?.querySelectorAll('button')).toHaveLength(0);
  });

  test.each([
    'past_due',
    'paused',
  ])('%s: Cancel ends it now, and it leaves the page', async (status) => {
    const ending = plan({ status } as Partial<UserCourseSubscription>);
    remote.cancelCourseSubscription.mockResolvedValue({
      success: true,
      data: { ...ending, status: 'cancelled' },
    });
    show([ending]);

    await press(/^Cancel$/);
    expect(document.body.textContent).toContain('It ends right away.');
    expect(document.body.textContent).not.toContain('It stays open until');
    await press(/^End it now$/);
    expect(document.body.querySelector('.mem-pp')).toBeNull();
    // The last one: its heading goes too.
    expect(document.body.querySelector('h2')).toBeNull();
    expect(toasts.add.mock.calls).toEqual([
      [
        {
          title: 'The Jade Path has ended. You are not charged again.',
          variant: 'neutral',
        },
      ],
    ]);
  });

  test('paid in the moment it was to end: it stays open, and why is said', async () => {
    const due = plan({ status: 'past_due' });
    remote.cancelCourseSubscription.mockResolvedValue({
      success: true,
      data: plan({
        status: 'cancelling',
        cancelAtPeriodEnd: true,
        canReactivate: true,
      }),
    });
    show([due]);
    await press(/^Cancel$/);
    await press(/^End it now$/);
    expect(toasts.add.mock.calls[0]?.[0]?.title).toBe(
      'Your payment had just gone through, so The Jade Path stays open until 30 December. You are not charged again.'
    );
    expect(button(/^Keep /)).not.toBeNull();
  });

  test('no longer offered: says why it ends, with nothing to press', () => {
    show([
      plan({
        cancelAtPeriodEnd: true,
        course: { ...plan().course, offSale: true },
      }),
    ]);
    const card = document.body.querySelector('.mem-pp');
    expect(card?.textContent).toContain('This portal is no longer offered.');
    expect(card?.textContent).not.toContain('You cancelled.');
    expect(card?.querySelectorAll('button')).toHaveLength(0);
  });

  test('Change, Choose yearly, Pay: the preview is sent back unchanged, and the receipts are read again', async () => {
    remote.previewCoursePlanBillingChange.mockResolvedValue({
      success: true,
      data: PREVIEW,
    });
    const yearly = plan({ billingInterval: 'year', amountCents: 8000 });
    remote.changeCoursePlanBilling.mockResolvedValue({
      success: true,
      data: yearly,
    });
    show([plan()]);

    await press(/^Change$/);
    await press(/^Choose$/);
    expect(remote.previewCoursePlanBillingChange).toHaveBeenCalledWith({
      courseSubscriptionId: 'cs-1',
      organizationId: ORG,
      billingInterval: 'year',
    });

    await press(/^Pay £72\.27 and move to yearly$/);
    expect(remote.changeCoursePlanBilling).toHaveBeenCalledTimes(1);
    expect(remote.changeCoursePlanBilling).toHaveBeenCalledWith({
      courseSubscriptionId: 'cs-1',
      organizationId: ORG,
      billingInterval: 'year',
      prorationDate: PREVIEW.prorationDate,
      newRecurringAmountCents: PREVIEW.newRecurringAmountCents,
      quote: PREVIEW.quote,
    });
    expect(toasts.success).toHaveBeenCalledTimes(1);
    expect(onpaid).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('£80.00 a year');
  });

  test('a portal the read says does not sell both has no Change, only Cancel', () => {
    show([plan({ sellsBoth: false })]);
    expect(button(/^Change$/)).toBeNull();
    expect(button(/^Cancel$/)).not.toBeNull();
  });

  test('a price withdrawn after the read: the preview’s refusal takes Change away', async () => {
    remote.previewCoursePlanBillingChange.mockResolvedValue({
      success: false,
      code: 'COURSE_PLAN_BILLING_NOT_SOLD',
      status: 409,
    });
    show([plan()]);

    await press(/^Change$/);
    await press(/^Choose$/);
    expect(document.body.textContent).toContain(
      'This portal is not offered monthly and yearly just now.'
    );
    expect(remote.changeCoursePlanBilling).not.toHaveBeenCalled();

    await press(/^Close$/);
    expect(button(/^Change$/)).toBeNull();
    expect(button(/^Cancel$/)).not.toBeNull();
  });

  test('Cancel, then Undo keeps the plan', async () => {
    const ending = plan({ cancelAtPeriodEnd: true, canReactivate: true });
    remote.cancelCourseSubscription.mockResolvedValue({
      success: true,
      data: ending,
    });
    remote.reactivateCourseSubscription.mockResolvedValue({
      success: true,
      data: plan(),
    });
    show([plan()]);

    await press(/^Cancel$/);
    expect(document.body.textContent).toContain(
      'If you cancel The Jade Path now:'
    );
    await press(/^Cancel on /);
    expect(remote.cancelCourseSubscription).toHaveBeenCalledWith({
      courseSubscriptionId: 'cs-1',
    });
    expect(button(/^Keep The Jade Path$/)).not.toBeNull();

    const undo = toasts.add.mock.calls[0]?.[0]?.action;
    expect(undo?.label).toBe('Undo');
    undo?.onPress();
    await settle();
    expect(remote.reactivateCourseSubscription).toHaveBeenCalledWith({
      courseSubscriptionId: 'cs-1',
    });
    expect(button(/^Change$/)).not.toBeNull();
  });

  test('Keep on a portal no longer on sale says why it cannot be kept', async () => {
    remote.reactivateCourseSubscription.mockResolvedValue({
      success: false,
      code: 'CONFLICT',
      detailsCode: 'COURSE_NOT_ON_SALE',
      status: 409,
    });
    show([plan({ cancelAtPeriodEnd: true, canReactivate: true })]);

    await press(/^Keep The Jade Path$/);
    expect(toasts.error).toHaveBeenCalledWith(
      'This portal is no longer offered, so it cannot be kept.'
    );
  });
});
