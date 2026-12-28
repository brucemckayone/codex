/**
 * A course plan's Cancel lets go of a waiting move to monthly first
 * (Codex-4mxee.10.7): Stripe runs a scheduled subscription's cancel through
 * its schedule. Stripe is a stand-in: no call leaves the process.
 */
import type Stripe from 'stripe';
import { describe, expect, it, vi } from 'vitest';
import { cancelCourseSubscriptionAtPeriodEnd } from '../course-billing-wait';

const RECORD = {
  codex_move_interval: 'month',
  codex_move_price_id: 'price_month',
  codex_move_amount: '800',
};

function stripeWith(
  live: Partial<Stripe.Subscription>,
  scheduleMetadata: Record<string, string> = {}
) {
  const stripe = {
    subscriptions: {
      retrieve: vi.fn(async (id: string) => ({
        id,
        schedule: null,
        metadata: {},
        ...live,
      })),
      update: vi.fn(async () => ({})),
      cancel: vi.fn(async () => ({})),
    },
    subscriptionSchedules: {
      retrieve: vi.fn(async (id: string) => ({
        id,
        metadata: scheduleMetadata,
      })),
      release: vi.fn(async () => ({})),
    },
  };
  return { stripe, client: stripe as unknown as Stripe };
}

describe('cancelCourseSubscriptionAtPeriodEnd', () => {
  it('nothing waiting: the cancel alone, under the key given', async () => {
    const { stripe, client } = stripeWith({});

    await cancelCourseSubscriptionAtPeriodEnd(client, 'sub_course', 'k1');

    expect(stripe.subscriptionSchedules.release).not.toHaveBeenCalled();
    expect(stripe.subscriptions.update).toHaveBeenCalledWith(
      'sub_course',
      { cancel_at_period_end: true },
      { idempotencyKey: 'k1' }
    );
  });

  it('a move to monthly waits: our schedule let go, then cancelled with the record cleared', async () => {
    const { stripe, client } = stripeWith(
      { schedule: 'sub_sched_1', metadata: RECORD },
      { codex_billing_change: 'waiting' }
    );

    await cancelCourseSubscriptionAtPeriodEnd(client, 'sub_course', 'k1');

    expect(stripe.subscriptionSchedules.release).toHaveBeenCalledWith(
      'sub_sched_1',
      {},
      { idempotencyKey: 'k1_release' }
    );
    expect(stripe.subscriptions.update).toHaveBeenCalledWith(
      'sub_course',
      {
        cancel_at_period_end: true,
        metadata: {
          codex_move_interval: '',
          codex_move_price_id: '',
          codex_move_amount: '',
        },
      },
      // Other parameters under the same key are refused for 24 hours.
      { idempotencyKey: 'k1_calloff' }
    );
    const released =
      stripe.subscriptionSchedules.release.mock.invocationCallOrder[0] ?? 0;
    const cancelled =
      stripe.subscriptions.update.mock.invocationCallOrder[0] ?? 0;
    expect(released).toBeLessThan(cancelled);
  });

  it('a paused one is ended now: its paid period ended when it was paused', async () => {
    const { stripe, client } = stripeWith({ status: 'paused' });

    await cancelCourseSubscriptionAtPeriodEnd(client, 'sub_course', 'k1');

    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
    expect(stripe.subscriptions.cancel).toHaveBeenCalledExactlyOnceWith(
      'sub_course',
      expect.objectContaining({ prorate: false }),
      { idempotencyKey: 'k1_paused' }
    );
  });

  it("someone else's schedule is left alone, and Stripe's refusal stands", async () => {
    const { stripe, client } = stripeWith(
      { schedule: 'sub_sched_1' },
      { made_in: 'dashboard' }
    );
    stripe.subscriptions.update.mockRejectedValueOnce(
      new Error('managed by a subscription schedule')
    );

    await expect(
      cancelCourseSubscriptionAtPeriodEnd(client, 'sub_course', 'k1')
    ).rejects.toThrow('managed by a subscription schedule');
    expect(stripe.subscriptionSchedules.release).not.toHaveBeenCalled();
  });
});
