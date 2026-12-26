/**
 * The rules of a refusal, each by itself. What the page does with one is in
 * its own tests (`subscription-refusals`, `tier-change-*`).
 */
import { describe, expect, it } from 'vitest';
import * as m from '$paraglide/messages';
import { describeRefusal, failureOf, standingUnknown } from './refusal';

const told = (
  failure: Parameters<typeof describeRefusal>[0],
  action: 'checkout' | 'change' = 'change'
) => describeRefusal(failure, action, 'MARROW');

describe('why a plan was refused', () => {
  it('goes by the inner code before the outer one', () => {
    const refusal = told({
      status: 409,
      code: 'CONFLICT',
      detailsCode: 'SUBSCRIPTION_DISPUTED',
    });
    expect(refusal.message).toBe(m.subscription_tier_change_disputed());
    expect(refusal.failed).toBe(false);
    expect(refusal.retryable).toBe(false);
  });

  it('names the space, and the way to look after a plan they have', () => {
    const refusal = told({ status: 409, code: 'ALREADY_SUBSCRIBED' });
    expect(refusal.message).toContain('MARROW');
    expect(refusal.manage).toBe(true);
  });

  it.each([
    'TIER_NOT_FOUND',
    'TIER_CHANGE_CANCELLING',
    'PENDING_MOVE_KEEP_FIRST',
    'TIER_CHANGE_INTERVAL_WHILE_MOVING',
  ])('reads the plans again when the page is out of date: %s', (code) => {
    const refusal = told({ status: 409, code: 'CONFLICT', detailsCode: code });
    expect(refusal.refreshPlans).toBe(true);
    expect(refusal.retryable).toBe(false);
  });

  it('shows the server’s own words for a declined payment, and for nothing else', () => {
    const own = 'Your card was declined.';
    const declined = told({
      status: 402,
      code: 'PAYMENT_REQUIRED',
      message: own,
    });
    expect(declined.message).toBe(own);
    // The same card is declined again until it is changed.
    expect(declined.retryable).toBe(false);
    expect(told({ status: 402, code: 'PAYMENT_REQUIRED' }).message).toBe(
      m.pricing_refusal_payment_declined()
    );
    const internal = 'Stripe Price not configured for this tier and interval';
    expect(
      told({ status: 400, code: 'BUSINESS_LOGIC_ERROR', message: internal })
        .message
    ).not.toContain(internal);
  });

  it.each([
    [{}, true],
    [{ status: 500, code: 'INTERNAL' }, true],
    [{ status: 408, code: 'TIMEOUT' }, true],
    [{ status: 429, code: 'RATE_LIMITED' }, true],
    [{ status: 422, code: 'SOMETHING_ELSE' }, false],
  ])('offers to try again only where it can work: %o', (failure, retryable) => {
    for (const action of ['checkout', 'change'] as const) {
      const refusal = told(failure, action);
      expect(refusal.failed).toBe(true);
      expect(refusal.retryable).toBe(retryable);
    }
  });

  it('reads an answer with no code as no answer', () => {
    expect(failureOf({ success: false })).toEqual({});
    expect(failureOf({ code: 'X', status: 400 })).toMatchObject({ code: 'X' });
  });

  it('sells nothing while it is not known what they hold', () => {
    expect(standingUnknown()).toMatchObject({ failed: true, retryable: false });
  });
});
