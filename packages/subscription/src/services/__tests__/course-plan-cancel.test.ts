/**
 * A portal's plan cancelled by its member: what is written to our row, and
 * whether its grant goes with it. What happens at Stripe is `endNow`'s
 * (ended-by-member.test.ts) and `cancelCourseSubscriptionAtPeriodEnd`'s.
 */
import { courseSubscriptions, entitlements } from '@codex/database/schema';
import type Stripe from 'stripe';
import { describe, expect, it, vi } from 'vitest';
import { cancelCoursePlan } from '../course-plan-cancel';

function press(ours: string, atStripe: string, cancelAtPeriodEnd = false) {
  const stripe = {
    subscriptions: {
      retrieve: vi.fn(async () => ({
        id: 'sub_1',
        status: atStripe,
        metadata: {},
      })),
      cancel: vi.fn(async () => ({})),
      update: vi.fn(async () => ({})),
    },
    invoices: { list: async () => ({ data: [] }) },
  };
  const written: Array<{ table: unknown; values: Record<string, unknown> }> =
    [];
  const tx = {
    update: (table: unknown) => ({
      set: (values: Record<string, unknown>) => {
        written.push({ table, values });
        return { where: async () => undefined };
      },
    }),
  };
  const done = cancelCoursePlan(
    {
      stripe: stripe as unknown as Stripe,
      environment: 'test',
      obs: { info: vi.fn(), error: vi.fn() },
      withLock: (write) => write(tx as never),
    },
    {
      id: 'cs_1',
      userId: 'u_1',
      courseId: 'c_1',
      courseTitle: 'The Jade Path',
      stripeSubscriptionId: 'sub_1',
      status: ours,
      cancelAtPeriodEnd,
      currentPeriodEnd: new Date('2027-01-28T00:00:00Z'),
      updatedAt: new Date('2026-12-28T00:00:00Z'),
    }
  );
  return { done, stripe, written };
}

describe('cancelCoursePlan', () => {
  it('paid for: it is set to end with its period, and stays open', async () => {
    const { done, stripe, written } = press('active', 'active');
    await done;
    expect(stripe.subscriptions.cancel).not.toHaveBeenCalled();
    expect(written).toEqual([
      {
        table: courseSubscriptions,
        values: expect.objectContaining({
          status: 'cancelling',
          cancelAtPeriodEnd: true,
        }),
      },
    ]);
  });

  it.each([
    'past_due',
    'paused',
  ])('%s: it ends now, and what it opened goes with it', async (status) => {
    const { done, stripe, written } = press(status, status);
    await done;
    expect(stripe.subscriptions.cancel).toHaveBeenCalledTimes(1);
    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
    expect(written).toEqual([
      {
        table: courseSubscriptions,
        values: expect.objectContaining({ status: 'cancelled' }),
      },
      { table: entitlements, values: { revokedAt: expect.any(Date) } },
    ]);
  });

  it('paid at Stripe while ours still says that it is due: kept to the end, and shown so', async () => {
    const { done, stripe, written } = press('past_due', 'active');
    await done;
    expect(stripe.subscriptions.cancel).not.toHaveBeenCalled();
    expect(written).toHaveLength(1);
    expect(written[0]?.values).toMatchObject({
      status: 'cancelling',
      cancelAtPeriodEnd: true,
    });
  });

  it('set to end already: nothing is asked again, but for one with a payment due', async () => {
    const again = press('cancelling', 'active', true);
    await again.done;
    expect(again.stripe.subscriptions.retrieve).not.toHaveBeenCalled();
    expect(again.written).toEqual([]);

    const due = press('past_due', 'past_due', true);
    await due.done;
    expect(due.stripe.subscriptions.cancel).toHaveBeenCalledTimes(1);
  });
});
