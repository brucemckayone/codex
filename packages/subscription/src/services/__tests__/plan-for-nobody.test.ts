/**
 * When a plan, or a payment for it, came for an account that is gone. The
 * services' own suites (subscription-drift, course-subscription-drift) prove
 * what is then done with it, against a real database.
 */
import type Stripe from 'stripe';
import { describe, expect, it, vi } from 'vitest';
import { paidForNobody } from '../plan-for-nobody';

const DELETED_AT = new Date('2026-12-28T12:00:00.000Z');
const HOUR = 60 * 60;
const secondsAfter = (seconds: number) => DELETED_AT.getTime() / 1000 + seconds;

function asked(
  live: Partial<Stripe.Subscription>,
  deletedAt: Date | null = DELETED_AT
) {
  const retrieve = vi.fn(async () => ({
    id: 'sub_1',
    status: 'active',
    cancel_at_period_end: false,
    latest_invoice: 'in_latest',
    ended_at: null,
    ...live,
  }));
  // The query asks for a deleted account only, so one that is there is no row.
  const rows = deletedAt ? [{ deletedAt }] : [];
  const db = {
    select: () => ({
      from: () => ({ where: () => ({ limit: async () => rows }) }),
    }),
  };
  const deps = {
    db,
    stripe: { subscriptions: { retrieve } },
  } as unknown as Parameters<typeof paidForNobody>[0];
  return {
    retrieve,
    of: (invoice?: { id: string; paidAt: number | null }) =>
      paidForNobody(
        deps,
        { userId: 'user_1', stripeSubscriptionId: 'sub_1' },
        invoice &&
          ({
            id: invoice.id,
            status_transitions: { paid_at: invoice.paidAt },
          } as Stripe.Invoice)
      ),
  };
}

describe('paidForNobody', () => {
  it('nothing of an account that is there, and Stripe is not asked', async () => {
    const { of, retrieve } = asked({}, null);
    expect(await of({ id: 'in_latest', paidAt: secondsAfter(1) })).toBe(
      undefined
    );
    expect(retrieve).not.toHaveBeenCalled();
  });

  it.each([
    'active',
    'past_due',
    'incomplete',
    'unpaid',
    'paused',
  ] as const)('a plan that is %s and would go on', async (status) => {
    expect(await asked({ status }).of()).toMatchObject({
      isInvoiceToo: false,
      live: { status },
    });
  });

  it('its latest payment too, though it was made a moment before', async () => {
    const paidAt = secondsAfter(-5);
    const { of } = asked({});
    expect(await of({ id: 'in_latest', paidAt })).toMatchObject({
      isInvoiceToo: true,
    });
    // An earlier one, told again: that one bought what it was for.
    expect(await of({ id: 'in_earlier', paidAt })).toMatchObject({
      isInvoiceToo: false,
    });
  });

  it('not a plan that was set to end, nor what was paid for it before', async () => {
    const { of } = asked({ cancel_at_period_end: true });
    expect(await of()).toBe(undefined);
    expect(await of({ id: 'in_latest', paidAt: secondsAfter(-HOUR) })).toBe(
      undefined
    );
  });

  it('but a payment for it that goes through after', async () => {
    const { of } = asked({ cancel_at_period_end: true });
    expect(
      await of({ id: 'in_latest', paidAt: secondsAfter(HOUR) })
    ).toMatchObject({ isInvoiceToo: true });
  });

  it('a late payment for a plan that had ended is for time they had', async () => {
    const late = { id: 'in_latest', paidAt: secondsAfter(HOUR) };
    expect(
      await asked({ status: 'canceled', ended_at: secondsAfter(-HOUR) }).of(
        late
      )
    ).toBe(undefined);
    // Ended because its account is gone: it bought nothing.
    expect(
      await asked({ status: 'canceled', ended_at: secondsAfter(60) }).of(late)
    ).toMatchObject({ isInvoiceToo: true });
  });
});
