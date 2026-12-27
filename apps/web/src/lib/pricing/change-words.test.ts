import { describe, expect, test } from 'vitest';
import type { PendingTierChange, TierChangePreview } from '$lib/types';
import { formatSentenceDate } from '$lib/utils/format';
import * as m from '$paraglide/messages';
import {
  changeTitle,
  clearedMoveWords,
  confirmLabel,
  creditNote,
  keepFirstWords,
  priceInWords,
  thenWords,
  twoStepsWords,
  waitWords,
} from './change-words';
import type { MessagePart } from './emphasis';

const RENEWS = '2027-01-12T00:00:00.000Z';
const YEAR_ENDS = '2027-09-03T00:00:00.000Z';
const renews = formatSentenceDate(RENEWS);
const yearEnds = formatSentenceDate(YEAR_ENDS);

const basic = { id: 'basic', name: 'Basic' };
const pro = { id: 'pro', name: 'Pro' };
const held = {
  tierId: 'pro',
  planName: 'Pro',
  periodEnd: RENEWS,
  pendingMove: null as PendingTierChange | null,
};

const preview = (over: Partial<TierChangePreview> = {}): TierChangePreview => ({
  amountDueCents: 0,
  prorationLineItems: [],
  newRecurringAmountCents: 1250,
  newRecurringInterval: 'month',
  prorationDate: 1,
  isUpgrade: false,
  takesEffect: 'now',
  currentPeriodEnd: RENEWS,
  billingChange: null,
  replaces: null,
  ...over,
});
const toMonthly = {
  interval: 'month' as const,
  amountCents: 500,
  effectiveAt: YEAR_ENDS,
};
const waitingOn = (tierId: string, interval: 'month' | 'year') => ({
  tierId,
  tierName: 'Basic',
  interval,
  amountCents: 5000,
});
const move = (over: Partial<PendingTierChange> = {}): PendingTierChange => ({
  kind: 'plan',
  tierId: 'basic',
  tierName: 'Basic',
  amountCents: 500,
  billingInterval: 'month',
  effectiveAt: RENEWS,
  laterPrice: null,
  ...over,
});

const text = (parts: MessagePart[]) => parts.map((p) => p.text).join('');
const strong = (parts: MessagePart[]) =>
  parts.filter((p) => p.strong).map((p) => p.text);

describe('a price inside a sentence', () => {
  test('has pence only when there are some', () => {
    expect(priceInWords(1200)).toBe('£12');
    expect(priceInWords(1250)).toBe('£12.50');
  });
});

describe('the title', () => {
  const change = {
    tier: basic,
    step: null,
    preview: null,
    upgrade: false,
    replacing: false,
  } as Parameters<typeof changeTitle>[0];
  const title = (over: Partial<typeof change>) =>
    changeTitle({ ...change, ...over }, held, 'year');

  test('is the card’s word until the preview says otherwise', () => {
    expect(title({ upgrade: true })).toBe(
      m.pricing_change_title_upgrade({ plan: 'Basic' })
    );
    expect(title({ upgrade: true, preview: preview() })).toBe(
      m.pricing_change_title_switch({ plan: 'Basic' })
    );
  });

  test('says "instead" where a waiting move is replaced', () => {
    const waits = preview({ takesEffect: 'period_end' });
    expect(title({ preview: waits, replacing: true })).toBe(
      m.pricing_change_title_instead({ plan: 'Basic' })
    );
  });

  test('names the billing where only the billing moves', () => {
    const waits = preview({
      takesEffect: 'period_end',
      billingChange: toMonthly,
    });
    expect(title({ preview: waits, tier: pro })).toBe(
      m.pricing_change_title_billing_month()
    );
    expect(title({ preview: waits })).toBe(
      m.pricing_change_title_two_steps_month({ plan: 'Basic' })
    );
    expect(title({ step: 'interval_while_moving' })).toBe(
      m.pricing_change_title_billing_year()
    );
  });

  test('is empty with no plan chosen', () => {
    expect(title({ tier: null })).toBe('');
  });
});

describe('what waits', () => {
  test('nothing, when the change is made now', () => {
    expect(waitWords(preview(), basic, held, false)).toBeNull();
  });

  test('a cheaper plan: kept until the renewal, with the aside', () => {
    const said = waitWords(
      preview({ takesEffect: 'period_end' }),
      basic,
      held,
      false
    );
    expect(text(said?.line ?? [])).toBe(
      m.pricing_change_wait({ currentPlan: 'Pro', date: renews })
    );
    expect(strong(said?.line ?? [])).toEqual(['Pro', renews]);
    expect(said?.aside).toBe(
      m.pricing_change_wait_aside({ currentPlan: 'Pro' })
    );
  });

  test('instead of what waits: named, and no aside', () => {
    const said = waitWords(
      preview({ takesEffect: 'period_end' }),
      { id: 'mid', name: 'Mid' },
      { ...held, pendingMove: move() },
      true
    );
    expect(text(said?.line ?? [])).toBe(
      m.pricing_change_wait_instead({
        currentPlan: 'Pro',
        date: renews,
        plan: 'Mid',
        movingTo: 'Basic',
      })
    );
    expect(said?.aside).toBeNull();
  });

  // The five of Codex-2hxff.97. The date is the year's end, never the renewal
  // the preview carries beside it.
  test.each([
    [
      'the same plan, monthly',
      pro,
      { takesEffect: 'period_end' as const },
      m.pricing_change_wait_billing_month({ date: yearEnds, price: '£5' }),
      m.pricing_change_wait_aside_billing(),
    ],
    [
      'a cheaper plan and monthly',
      basic,
      { takesEffect: 'period_end' as const },
      m.pricing_change_wait_plan_and_billing_month({
        currentPlan: 'Pro',
        date: yearEnds,
        plan: 'Basic',
        price: '£5',
      }),
      m.pricing_change_wait_aside({ currentPlan: 'Pro' }),
    ],
    [
      'the plan that waits, monthly and not yearly',
      basic,
      {
        takesEffect: 'period_end' as const,
        replaces: waitingOn('basic', 'year'),
      },
      m.pricing_change_wait_billing_instead({
        currentPlan: 'Pro',
        date: yearEnds,
        plan: 'Basic',
        price: '£5',
        movingPrice: '£50',
      }),
      null,
    ],
    [
      'a dearer plan now, monthly later',
      basic,
      { amountDueCents: 300 },
      m.pricing_change_upgrade_then_billing_month({
        plan: 'Basic',
        date: yearEnds,
      }),
      null,
    ],
    [
      'a plan at the same price now, monthly later',
      basic,
      {},
      m.pricing_change_same_price_then_billing_month({
        plan: 'Basic',
        date: yearEnds,
      }),
      null,
    ],
  ])('billing: %s', (_name, to, over, line, aside) => {
    const said = waitWords(
      preview({ billingChange: toMonthly, ...over }),
      to,
      held,
      false
    );
    expect(text(said?.line ?? [])).toBe(line);
    expect(said?.aside).toBe(aside);
  });

  test('billing, in place of anything that waits: no aside', () => {
    const said = waitWords(
      preview({
        takesEffect: 'period_end',
        billingChange: toMonthly,
        replaces: waitingOn('basic', 'month'),
      }),
      pro,
      held,
      false
    );
    expect(said?.aside).toBeNull();
  });
});

describe('what each period bills after', () => {
  test('the new price, from the renewal, in the way a look writes it', () => {
    expect(thenWords(preview({ newRecurringInterval: 'year' }))).toEqual({
      bills: m.pricing_change_then_year({ price: '£12.50' }),
      starting: m.pricing_change_starting({ date: renews }),
    });
    expect(thenWords(preview(), () => 'twelve pounds').bills).toBe(
      m.pricing_change_then_month({ price: 'twelve pounds' })
    );
  });

  test('the monthly bill, from the year’s end, when billing waits', () => {
    expect(thenWords(preview({ billingChange: toMonthly }))).toEqual({
      bills: m.pricing_change_then_month({ price: '£5.00' }),
      starting: m.pricing_change_starting({ date: yearEnds }),
    });
  });
});

describe('the confirm', () => {
  test('says what is paid now, or from when it starts', () => {
    expect(confirmLabel(preview({ amountDueCents: 725 }))).toBe(
      m.pricing_change_confirm_pay({ amount: '£7.25' })
    );
    expect(confirmLabel(preview())).toBe(m.pricing_change_confirm_switch());
    expect(confirmLabel(preview({ takesEffect: 'period_end' }))).toBe(
      m.pricing_change_confirm_on({ date: renews })
    );
    expect(
      confirmLabel(
        preview({ takesEffect: 'period_end', billingChange: toMonthly })
      )
    ).toBe(m.pricing_change_confirm_on({ date: yearEnds }));
  });
});

describe('the credit', () => {
  const credited = {
    amountDueCents: -400,
    prorationLineItems: [{ description: null, amountCents: -400 }],
  };

  test('is said of a cheaper plan made now', () => {
    expect(creditNote(preview(credited))).toBe(m.pricing_change_credit_note());
  });

  test.each([
    ['with no line of it', { amountDueCents: 0 }],
    ['of a dearer plan', { ...credited, isUpgrade: true }],
    ['when something is paid', { ...credited, amountDueCents: 1 }],
    [
      'when the plan waits',
      { ...credited, takesEffect: 'period_end' as const },
    ],
    ['when the billing waits', { ...credited, billingChange: toMonthly }],
  ])('is not said %s', (_name, over) => {
    expect(creditNote(preview(over))).toBeNull();
  });
});

describe('the questions before a preview, and after a refusal', () => {
  test('a move of plan and a move of billing are each named', () => {
    expect(text(keepFirstWords(move(), pro))).toBe(
      m.pricing_change_keep_first({
        movingTo: 'Basic',
        date: renews,
        plan: 'Pro',
      })
    );
    // Another plan and its billing together: it is the plan that is named.
    expect(text(keepFirstWords(move({ kind: 'plan_and_billing' }), pro))).toBe(
      text(keepFirstWords(move(), pro))
    );
    expect(text(keepFirstWords(move({ kind: 'billing' }), pro))).toBe(
      m.pricing_change_keep_first_billing({ date: renews, plan: 'Pro' })
    );
    expect(clearedMoveWords(move(), 'Pro')).toBe(
      m.pricing_change_declined_after_keep({
        currentPlan: 'Pro',
        movingTo: 'Basic',
      })
    );
    expect(clearedMoveWords(move({ kind: 'billing' }), 'Pro')).toBe(
      m.pricing_change_declined_after_keep_billing({ currentPlan: 'Pro' })
    );
  });

  test('two steps, in order', () => {
    const steps = twoStepsWords(basic, held);
    expect(steps).toHaveLength(2);
    expect(strong(steps[0] ?? [])).toContain(renews);
    expect(strong(steps[1] ?? [])).toEqual([m.pricing_change_billing_year()]);
  });
});
