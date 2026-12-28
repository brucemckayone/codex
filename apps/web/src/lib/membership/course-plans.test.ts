/**
 * Your portal plans (Codex-4mxee.10.7; home-you U2 kit/you2.js): what each
 * plan offers to press, its words, and the change's input.
 */

import type { PlanPaymentMethod } from '@codex/shared-types';
import { describe, expect, it, vi } from 'vitest';
import type { UserCourseSubscription } from '$lib/types';
import {
  actsOf,
  billingOptions,
  coursePlanChangeInput,
  membershipChangeInput,
  planCancelGo,
  planCancelTicks,
  planView,
  retryOf,
  stayYearly,
} from './course-plans';

function plan(
  over: Partial<UserCourseSubscription> = {}
): UserCourseSubscription {
  return {
    id: 'cs-jade',
    status: 'active',
    billingInterval: 'month',
    amountCents: 800,
    currentPeriodEnd: '2026-12-30T10:00:00.000Z',
    cancelAtPeriodEnd: false,
    disputedAt: null,
    waitingBilling: null,
    canReactivate: false,
    sellsBoth: true,
    course: {
      id: 'course-jade',
      title: 'The Jade Path',
      slug: 'jade',
      offSale: false,
    },
    organization: null,
    ...over,
  };
}

const DISPUTED = { disputedAt: '2026-11-01T00:00:00.000Z' };

const LOOK = {
  coverImageUrl: 'https://cdn/jade.webp',
  world: null,
  stageCount: 5,
  practiceCount: 14,
};

describe('actsOf: what a plan offers', () => {
  it('a live plan: Change and Cancel', () => {
    expect(actsOf(plan(), false)).toEqual({ kind: 'manage', change: true });
  });

  it('not sold both ways: Cancel only (the read says so, or a later preview did)', () => {
    expect(actsOf(plan({ sellsBoth: false }), false)).toEqual({
      kind: 'manage',
      change: false,
    });
    // A price withdrawn after the read: the preview's refusal is the fallback.
    expect(actsOf(plan(), true)).toEqual({ kind: 'manage', change: false });
  });

  it('billing paused for a dispute: no Change', () => {
    expect(actsOf(plan({ status: 'paused' }), false)).toEqual({
      kind: 'manage',
      change: false,
    });
  });

  it('disputed: Cancel only, whatever else is true of it', () => {
    const stopOnly = { kind: 'manage', change: false };
    expect(actsOf(plan(DISPUTED), false)).toEqual(stopOnly);
    // Not Change card: billing is held, and the card is not what is wrong.
    expect(actsOf(plan({ ...DISPUTED, status: 'past_due' }), false)).toEqual(
      stopOnly
    );
    expect(
      actsOf(
        plan({
          ...DISPUTED,
          billingInterval: 'year',
          waitingBilling: {
            interval: 'month',
            amountCents: 800,
            effectiveAt: '2027-03-09T00:00:00.000Z',
          },
        }),
        false
      )
    ).toEqual(stopOnly);
  });

  it('disputed and set to end: nothing to press, not even Keep', () => {
    expect(
      actsOf(
        plan({ ...DISPUTED, cancelAtPeriodEnd: true, canReactivate: true }),
        false
      )
    ).toEqual({ kind: 'ending' });
  });

  it('a payment due: Change card, with Cancel beside it', () => {
    expect(actsOf(plan({ status: 'past_due' }), false)).toEqual({
      kind: 'card',
    });
  });

  it('cancelled and still sold: Keep; no longer sold: nothing to press', () => {
    expect(
      actsOf(plan({ cancelAtPeriodEnd: true, canReactivate: true }), false)
    ).toEqual({ kind: 'keep' });
    expect(
      actsOf(plan({ cancelAtPeriodEnd: true, canReactivate: false }), false)
    ).toEqual({ kind: 'ending' });
  });

  it('a move to monthly waiting: Stay yearly', () => {
    const waiting = plan({
      billingInterval: 'year',
      amountCents: 8000,
      waitingBilling: {
        interval: 'month',
        amountCents: 800,
        effectiveAt: '2027-03-09T00:00:00.000Z',
      },
    });
    expect(actsOf(waiting, false)).toEqual({ kind: 'stay' });
  });
});

describe('planView: the words on each plan', () => {
  it('renews, with its size from the Portals read', () => {
    expect(planView(plan(), LOOK, null)).toMatchObject({
      name: 'The Jade Path',
      price: '£8.00 a month',
      status: 'Renews on 30 December.',
      opens: 'Its five stages and 14 practices, and whatever is added to it.',
      state: 'active',
      cover: 'https://cdn/jade.webp',
    });
  });

  it('disputed: never that it renews, nor what it opens', () => {
    const held =
      'A payment for your plan is being looked into. Until that is settled, what it opens is closed and the plan cannot be changed.';
    for (const over of [{}, { status: 'past_due' as const }]) {
      expect(
        planView(plan({ ...DISPUTED, ...over }), LOOK, null)
      ).toMatchObject({ state: 'disputed', status: held, opens: '' });
    }
    // Set to end as well: also when, so somebody who cancelled sees it was done.
    expect(
      planView(plan({ ...DISPUTED, cancelAtPeriodEnd: true }), LOOK, null)
    ).toMatchObject({
      state: 'disputed',
      status: `${held} It ends on 30 December. You are not charged again.`,
      opens: '',
    });
  });

  it('no longer offered: says that is why it ends', () => {
    const withdrawn = plan({
      cancelAtPeriodEnd: true,
      course: { ...plan().course, offSale: true },
    });
    expect(planView(withdrawn, LOOK, null)).toMatchObject({
      state: 'ends',
      status:
        'This portal is no longer offered. It stays open until 30 December, and you are not charged again.',
    });
  });

  it('cancelling a disputed one says when it ends, and not that it stays open', () => {
    expect(planCancelTicks(plan(), true)).toEqual([
      'It stays open until 30 December. You are not charged again.',
      'After that its stages close. Where you got to is kept, if you come back.',
      'Your membership is not changed.',
    ]);
    expect(planCancelTicks(plan(DISPUTED), false)).toEqual([
      'It ends on 30 December. You are not charged again.',
      'After that its stages close. Where you got to is kept, if you come back.',
    ]);
    expect(planCancelGo(plan())).toBe('Cancel on 30 December');
  });

  it('a payment due, or paused: cancelling ends it now, and names no day', () => {
    for (const over of [{}, DISPUTED]) {
      expect(
        planCancelTicks(plan({ ...over, status: 'past_due' }), true)
      ).toEqual([
        'It ends right away. The payment that is due is dropped, and you are not charged again.',
        'Its stages close right away too. Where you got to is kept, if you come back.',
        'Your membership is not changed.',
      ]);
    }
    expect(planCancelTicks(plan({ status: 'paused' }), false)).toEqual([
      'It ends right away. You are not charged again.',
      'Your place in everything you started is kept, if you come back.',
    ]);
    for (const status of ['past_due', 'paused'] as const) {
      expect(planCancelGo(plan({ status }))).toBe('End it now');
    }
  });

  it('ends, is due (with and without the next try), or waits for monthly', () => {
    expect(planView(plan({ cancelAtPeriodEnd: true }), LOOK, null).status).toBe(
      'You cancelled. It stays open until 30 December.'
    );
    expect(
      planView(plan({ status: 'past_due' }), LOOK, '2026-12-03T09:00:00.000Z')
        .status
    ).toBe('A payment is due. We try your card again on 3 December.');
    expect(planView(plan({ status: 'past_due' }), LOOK, null).status).toBe(
      'A payment is due. We try your card again soon.'
    );
    const waiting = plan({
      billingInterval: 'year',
      amountCents: 8000,
      waitingBilling: {
        interval: 'month',
        amountCents: 800,
        effectiveAt: '2027-03-09T00:00:00.000Z',
      },
    });
    expect(planView(waiting, LOOK, null)).toMatchObject({
      price: '£80.00 a year',
      status: 'Moves to monthly on 9 March 2027: £8.00 a month.',
    });
  });

  it('a portal not on the Portals read: no cover, its stages unnamed', () => {
    expect(planView(plan(), null, null)).toMatchObject({
      cover: null,
      opens: 'Its stages and practices, and whatever is added to it.',
    });
  });

  it('marks its own billing among the two', () => {
    expect(billingOptions(plan()).map((o) => [o.name, o.mine])).toEqual([
      ['Monthly', true],
      ['Yearly', false],
    ]);
  });
});

describe('the change’s input: the preview passed back unchanged', () => {
  const preview = {
    prorationDate: 1764590400,
    newRecurringAmountCents: 8000,
    quote: 'q.signed',
  };

  it('a portal plan into yearly carries its prorationDate, quote and price', () => {
    expect(coursePlanChangeInput(plan(), 'org-1', 'year', preview)).toEqual({
      courseSubscriptionId: 'cs-jade',
      organizationId: 'org-1',
      billingInterval: 'year',
      prorationDate: 1764590400,
      newRecurringAmountCents: 8000,
      quote: 'q.signed',
    });
  });

  it('a move that waits has no quote, and sends none', () => {
    const input = coursePlanChangeInput(plan(), 'org-1', 'month', {
      prorationDate: 1764590400,
      newRecurringAmountCents: 800,
    });
    expect(input).not.toHaveProperty('quote');
  });

  it('the membership’s, the same way', () => {
    expect(
      membershipChangeInput(
        'org-1',
        { tierId: 'tier-circle', interval: 'year' },
        preview
      )
    ).toEqual({
      organizationId: 'org-1',
      newTierId: 'tier-circle',
      billingInterval: 'year',
      prorationDate: 1764590400,
      newRecurringAmountCents: 8000,
      quote: 'q.signed',
    });
  });
});

describe('Stay yearly', () => {
  it('calls the waiting move off and hands back the plan', async () => {
    const kept = plan({ billingInterval: 'year', waitingBilling: null });
    const keep = vi.fn().mockResolvedValue({ success: true, data: kept });
    await expect(stayYearly(plan(), 'org-1', keep)).resolves.toEqual({
      ok: true,
      plan: kept,
    });
    expect(keep).toHaveBeenCalledWith({
      courseSubscriptionId: 'cs-jade',
      organizationId: 'org-1',
    });
  });

  it('a refusal changes nothing and says so', async () => {
    const keep = vi
      .fn()
      .mockResolvedValue({ success: false, code: 'CONFLICT' });
    await expect(stayYearly(plan(), 'org-1', keep)).resolves.toEqual({
      ok: false,
      code: 'CONFLICT',
    });
  });

  it('nobody answered: it has no code, for it may be done', async () => {
    const keep = vi.fn().mockRejectedValue(new Error('Failed to fetch'));
    const answer = await stayYearly(plan(), 'org-1', keep);
    expect(answer).toEqual({ ok: false });
  });
});

describe('retryOf', () => {
  it('reads Stripe’s next try for that plan only', () => {
    const paying = {
      planName: 'x',
      status: 'past_due',
      card: null,
      cardSource: null,
      waitingBilling: null,
    } as const;
    const cards: PlanPaymentMethod[] = [
      {
        ...paying,
        kind: 'membership',
        id: 'sub-1',
        nextAttempt: '2026-12-04T00:00:00.000Z',
      },
      {
        ...paying,
        kind: 'course',
        id: 'cs-jade',
        nextAttempt: '2026-12-03T00:00:00.000Z',
      },
    ];
    expect(retryOf(cards, 'course', 'cs-jade')).toBe(
      '2026-12-03T00:00:00.000Z'
    );
    expect(retryOf(cards, 'course', 'cs-other')).toBeNull();
    expect(retryOf(null, 'course', 'cs-jade')).toBeNull();
  });
});
