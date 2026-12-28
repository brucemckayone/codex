/**
 * Your membership's plan (Codex-4mxee.10.7; home-you U1 kit/you.js
 * `planCard`, `manage`): every state the page draws, in the mock's words.
 */
import { describe, expect, it } from 'vitest';
import type { CurrentSubscription, SubscriptionTier } from '$lib/types';
import {
  cancelGo,
  cancelRowLine,
  cancelTicks,
  changeRowLine,
  confirmWords,
  footOf,
  headLine,
  type MemberPlan,
  movedToast,
  optionsOf,
  planOf,
  statusLine,
  stayWords,
} from './plan';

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

describe('planOf: where the membership stands', () => {
  it('a monthly member renews, and is offered the year’s saving', () => {
    const plan = member();
    expect(plan).toMatchObject({
      kind: 'member',
      standing: 'renews',
      interval: 'month',
      priceCents: 499,
      saving: { percent: 16, yearCents: 5030 },
      toMonthly: null,
    });
  });

  it('a yearly member has no saving to offer', () => {
    const plan = member({ billingInterval: 'year', amountCents: 5030 });
    expect(plan.interval).toBe('year');
    expect(plan.saving).toBeNull();
  });

  it('cancelled and still open: it ends', () => {
    expect(member({ cancelAtPeriodEnd: true }).standing).toBe('ends');
  });

  it('a payment that did not go through: due, and still a member', () => {
    expect(member({ status: 'past_due' })).toMatchObject({
      kind: 'member',
      standing: 'due',
    });
  });

  it('a move to monthly waiting for the year’s end', () => {
    const plan = member({
      billingInterval: 'year',
      amountCents: 5030,
      pendingTierChange: {
        kind: 'billing',
        tierId: CIRCLE.id,
        tierName: 'Circle',
        amountCents: 499,
        billingInterval: 'month',
        effectiveAt: '2027-10-14T10:00:00.000Z',
        laterPrice: null,
      },
    });
    expect(plan.toMonthly).toEqual({
      amountCents: 499,
      effectiveAt: '2027-10-14T10:00:00.000Z',
    });
  });

  it('a membership that does not open the library is not a member’s plan', () => {
    const plan = planOf({
      current: current({ status: 'paused' }),
      tiers: [CIRCLE],
    });
    expect(plan).toEqual({
      kind: 'none',
      offer: {
        monthlyCents: 499,
        saving: expect.objectContaining({ percent: 16 }),
      },
    });
  });

  it('no membership: the cheapest plan is offered; none on sale offers nothing', () => {
    const dear = {
      ...CIRCLE,
      id: 'tier-inner',
      priceMonthly: 999,
      priceAnnual: 9990,
    };
    expect(planOf({ current: null, tiers: [dear, CIRCLE] })).toMatchObject({
      kind: 'none',
      offer: { monthlyCents: 499 },
    });
    expect(planOf({ current: null, tiers: [] })).toEqual({
      kind: 'none',
      offer: null,
    });
  });
});

describe('the page’s words, as the mock says them', () => {
  it('heads each state', () => {
    expect(headLine(member(), false)).toBe(
      'Circle, £4.99 a month. Renews on 14 December.'
    );
    expect(headLine(member({ cancelAtPeriodEnd: true }), false)).toBe(
      'Circle, until 14 December.'
    );
    expect(headLine(member({ status: 'past_due' }), false)).toBe(
      'Circle, £4.99 a month. A payment is due.'
    );
    const none = planOf({ current: null, tiers: [CIRCLE] });
    expect(headLine(none, true)).toBe(
      'You are not a member. What you bought is listed below.'
    );
    expect(headLine(none, false)).toBe('You are not a member yet.');
  });

  it('a payment due names Stripe’s next try, and says soon without it', () => {
    const due = member({ status: 'past_due' });
    expect(statusLine(due, '2026-12-04T09:00:00.000Z')).toBe(
      'A payment is due. We try your card again on 4 December.'
    );
    expect(statusLine(due, null)).toBe(
      'A payment is due. We try your card again soon.'
    );
  });

  it('the foot: Switch to yearly; Keep while it ends; nothing while due', () => {
    expect(footOf(member())).toEqual({
      text: '£50.30 a year saves 16%.',
      action: 'year',
    });
    expect(footOf(member({ cancelAtPeriodEnd: true }))).toEqual({
      text: 'Keep it, and nothing changes: £4.99 a month from 14 December. You are not charged until then.',
      action: 'keep',
    });
    expect(footOf(member({ status: 'past_due' }))).toBeNull();
    expect(
      footOf(member({ billingInterval: 'year', amountCents: 5030 }))
    ).toBeNull();
  });

  /** Down to a cheaper plan at the renewal: the row's own price is the next one. */
  const moving = (over: object = {}) =>
    member({
      amountCents: 299,
      heldAmountCents: 499,
      pendingTierChange: {
        kind: 'plan',
        tierId: 'tier-seed',
        tierName: 'Seed',
        amountCents: 299,
        billingInterval: 'month',
        effectiveAt: '2026-12-14T10:00:00.000Z',
        laterPrice: null,
        ...over,
      } as CurrentSubscription['pendingTierChange'],
    } as Partial<CurrentSubscription>);

  it('a move to another plan waits: when, to what, and the way to call it off; never that it renews', () => {
    const plan = moving();
    expect(headLine(plan, false)).toBe(
      'Circle, £4.99 a month. Moving to Seed on 14 December.'
    );
    expect(statusLine(plan, null)).toBe(
      'Moving to Seed on 14 December. You keep Circle until then. Seed is £2.99 a month after that.'
    );
    expect(statusLine(plan, null, (cents) => `${cents}p`)).toContain(
      'Seed is 299p a month'
    );
    expect(footOf(plan)).toEqual({
      text: 'You can call it off until then.',
      action: 'stay',
    });
    expect(stayWords(plan)).toBe('Keep current plan');
    // Cancelled or unpaid meanwhile: that is said first.
    const ending = { ...plan, standing: 'ends' } as const;
    expect(statusLine(ending, null)).toMatch(/^You cancelled\./);
    expect(footOf(ending)?.action).toBe('keep');
  });

  it('a move from the year to the month is stayed on by the year', () => {
    expect(stayWords(moving({ kind: 'billing' }))).toBe('Stay yearly');
  });

  it('a payment in dispute: that and nothing else; it can still be stopped', () => {
    for (const plan of [
      member({ disputedAt: '2026-12-01T10:00:00.000Z' }),
      { ...moving(), disputed: true },
    ]) {
      expect(headLine(plan, false)).toBe(
        'Circle, £4.99 a month. A payment for it is being looked into.'
      );
      const said = statusLine(plan, null);
      expect(said).toContain('looked into');
      expect(said).not.toMatch(/[Rr]enews|Moving/);
      expect(footOf(plan)).toBeNull();
      // What it opens is closed meanwhile: nothing says that it stays open.
      expect(cancelRowLine(plan)).toBe('It ends on 14 December.');
      expect(cancelTicks(plan, [])[0]).toBe(
        'It ends on 14 December. You are not charged again.'
      );
    }
  });

  it('a payment in dispute and set to end: also when it ends', () => {
    const said = statusLine(
      member({
        disputedAt: '2026-12-01T10:00:00.000Z',
        cancelAtPeriodEnd: true,
      }),
      null
    );
    expect(said).toContain('looked into');
    expect(said).toContain(
      'It ends on 14 December. You are not charged again.'
    );
    expect(said).not.toContain('stays open');
  });

  it('the rows: Cancel until it is set to end', () => {
    expect(changeRowLine(member())).toBe('Monthly now. Yearly saves 16%.');
    expect(changeRowLine(member({ billingInterval: 'year' }))).toBe(
      'Yearly now. Monthly is there too.'
    );
    expect(cancelRowLine(member())).toBe(
      'You keep everything until 14 December.'
    );
    expect(cancelRowLine(member({ cancelAtPeriodEnd: true }))).toBeNull();
    expect(cancelRowLine(member({ status: 'past_due' }))).toBe(
      'It ends right away, and nothing more is charged.'
    );
    expect(cancelGo(member())).toBe('Cancel on 14 December');
    // No day known: never "Cancel on " and then nothing.
    expect(cancelGo({ standing: 'renews', periodEnd: null })).toBe(
      'Cancel my membership'
    );
  });

  it('a payment due: cancelling ends it now, and promises no day', () => {
    for (const plan of [
      member({ status: 'past_due' }),
      // Looked into by a bank besides: it ends just the same.
      member({ status: 'past_due', disputedAt: '2026-12-01T10:00:00.000Z' }),
    ]) {
      const said = [
        cancelRowLine(plan),
        ...cancelTicks(plan, []),
        cancelGo(plan),
      ];
      expect(said).toEqual([
        'It ends right away, and nothing more is charged.',
        'It ends right away. The payment that is due is dropped, and you are not charged again.',
        'The members’ pieces and portals close right away too.',
        'Your place in everything you started is kept, if you come back.',
        'End it now',
      ]);
    }
  });

  it('cancelling says what is kept, by name', () => {
    expect(cancelTicks(member(), ['Bone Deep', 'Ceremonial Cacao'])).toEqual([
      'Everything stays open until 14 December. You are not charged again.',
      'After that, the members’ pieces and portals close.',
      'What you bought stays yours: Bone Deep and Ceremonial Cacao.',
      'Your place in everything you started is kept, if you come back.',
    ]);
    expect(cancelTicks(member(), [])).toHaveLength(3);
  });
});

describe('Change plan', () => {
  it('lists each plan on both billings, the member’s own marked', () => {
    const options = optionsOf(member(), [CIRCLE]);
    expect(options.map((o) => [o.name, o.cost, o.mine])).toEqual([
      ['Circle, monthly', '£4.99 a month', true],
      ['Circle, yearly', '£50.30 a year, saving 16%', false],
    ]);
  });

  it('keeps the member’s own plan listed when it is no longer on sale', () => {
    const options = optionsOf(member(), []);
    expect(options.map((o) => o.id)).toEqual([
      'tier-circle:month',
      'tier-circle:year',
    ]);
  });

  it('into yearly: starts today, charged less what is left of the month', () => {
    const plan = member();
    const yearly = optionsOf(plan, [CIRCLE])[1];
    expect(yearly).toBeDefined();
    if (!yearly) return;
    const preview = {
      amountDueCents: 4814,
      newRecurringAmountCents: 5030,
      newRecurringInterval: 'year' as const,
      prorationDate: Date.UTC(2026, 11, 1, 12) / 1000,
      takesEffect: 'now' as const,
    };
    expect(confirmWords(yearly, preview, plan)).toEqual({
      say: 'Yearly starts today. You pay £48.14 now: £50.30, less what is left of this month. It then renews each year on 1 December.',
      button: 'Pay £48.14 and move to yearly',
    });
    expect(movedToast(yearly, preview, plan)).toBe(
      'Done. You are yearly now: £48.14 paid today. The receipt is below.'
    );
  });

  it('out of yearly: waits for the year’s end, nothing charged', () => {
    const plan = member({
      billingInterval: 'year',
      amountCents: 5030,
      currentPeriodEnd: '2027-10-14T10:00:00.000Z',
    });
    const monthly = optionsOf(plan, [CIRCLE])[0];
    if (!monthly) throw new Error('no monthly option');
    const preview = {
      amountDueCents: 0,
      newRecurringAmountCents: 499,
      newRecurringInterval: 'month' as const,
      prorationDate: 1,
      takesEffect: 'period_end' as const,
    };
    expect(confirmWords(monthly, preview, plan)).toEqual({
      say: 'Monthly starts when this year ends, on 14 October 2027: then £4.99 a month. Nothing is charged or credited today.',
      button: 'Move to monthly',
    });
    expect(movedToast(monthly, preview, plan)).toBe(
      'Done. You move to monthly on 14 October 2027. Nothing is charged today.'
    );
  });
});
