/**
 * A course plan's change of billing (Codex-4mxee.10.7): the membership's
 * rules, the preview, and the change into yearly. Stripe and the database
 * are stand-ins: no call leaves the process. The scoping of the one select
 * (another person's plan, another org's) is proved against a real database
 * in course-plan-billing-service.integration.test.ts; here a refused select
 * is simply no row.
 */
import { refuseShutSpace } from '@codex/payments';
import { SpaceClosingError } from '@codex/service-errors';
import type Stripe from 'stripe';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  bothBillingsOnSale,
  type CoursePlanSaleRow,
  decideCourseBillingChange,
  refuseOnRow,
  sellsBothBillings,
} from '../course-billing-rules';
import { CoursePlanBillingService } from '../course-plan-billing-service';
import {
  mirroredBilling,
  toUserCourseSubscription,
} from '../course-subscription-cards';
import { tierChangeQuote } from '../tier-move';

// The space is open, but where a test says otherwise.
vi.mock('@codex/payments', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@codex/payments')>()),
  refuseShutSpace: vi.fn(async () => undefined),
}));

const USER_ID = 'buyerusid99999999999999999999';
const ORG_ID = '323e4567-e89b-12d3-a456-426614174002';
const PLAN_ID = '11111111-1111-4111-9111-111111111111';
const DAY = 86_400;
const now = () => Math.floor(Date.now() / 1000);

// ─── The rules ───────────────────────────────────────────────────────────────

describe('decideCourseBillingChange', () => {
  const live = {
    status: 'active',
    disputed: false,
    cancelling: false,
    sellsBoth: true,
    waitingInterval: null,
  } as const;

  it.each([
    [
      'monthly to yearly starts now',
      'month',
      'year',
      null,
      { kind: 'into_yearly' },
    ],
    [
      'yearly to monthly waits',
      'year',
      'month',
      null,
      { kind: 'out_of_yearly' },
    ],
    [
      'yearly to monthly again, already waiting: replaced',
      'year',
      'month',
      'month',
      { kind: 'out_of_yearly' },
    ],
    [
      'yearly, staying yearly, a move waits: Keep, not a change',
      'year',
      'year',
      'month',
      { refused: 'keep_first' },
    ],
    [
      'monthly, monthly: nothing to change',
      'month',
      'month',
      null,
      { refused: 'unchanged' },
    ],
    [
      'yearly, yearly: nothing to change',
      'year',
      'year',
      null,
      { refused: 'unchanged' },
    ],
  ] as const)('%s', (_, currentInterval, target, waitingInterval, verdict) => {
    expect(
      decideCourseBillingChange({
        ...live,
        currentInterval,
        target,
        waitingInterval,
      })
    ).toEqual(verdict);
  });

  it.each([
    ['past due', { status: 'past_due' }, 'payment_due'],
    ['set to cancel', { cancelling: true }, 'cancelling'],
    ['cancelling status', { status: 'cancelling' }, 'cancelling'],
    ['disputed', { disputed: true }, 'disputed'],
    ['paused for a dispute', { status: 'paused' }, 'disputed'],
    ['not sold both ways', { sellsBoth: false }, 'not_sold'],
  ] as const)('%s: refused either way', (_, facts, refusal) => {
    for (const [currentInterval, target] of [
      ['month', 'year'],
      ['year', 'month'],
    ] as const) {
      expect(
        decideCourseBillingChange({
          ...live,
          ...facts,
          currentInterval,
          target,
        })
      ).toEqual({ refused: refusal });
    }
    expect(refuseOnRow({ ...live, ...facts })).toBe(refusal);
  });

  it('a dispute outranks a payment due, which outranks a cancel', () => {
    expect(
      refuseOnRow({
        status: 'past_due',
        disputed: true,
        cancelling: true,
        sellsBoth: false,
      })
    ).toBe('disputed');
    expect(
      refuseOnRow({
        status: 'past_due',
        disputed: false,
        cancelling: true,
        sellsBoth: false,
      })
    ).toBe('payment_due');
  });
});

describe('bothBillingsOnSale: the one rule for selling both billings', () => {
  const ON_SALE: CoursePlanSaleRow = {
    courseOffSaleAt: null,
    courseDeletedAt: null,
    planActive: true,
    planDeletedAt: null,
    priceMonthly: 800,
    priceAnnual: 8000,
    monthlyPriceId: 'price_month',
    annualPriceId: 'price_year',
  };

  it('a live plan with both prices and both Stripe Prices sells both, and names them', () => {
    expect(bothBillingsOnSale(ON_SALE)).toEqual({
      priceMonthly: 800,
      priceAnnual: 8000,
      monthlyPriceId: 'price_month',
      annualPriceId: 'price_year',
    });
    expect(sellsBothBillings(ON_SALE)).toBe(true);
  });

  it.each([
    ['the course is off sale', { courseOffSaleAt: new Date() }],
    ['the course is deleted', { courseDeletedAt: new Date() }],
    ['the plan is not active', { planActive: false }],
    ['the course has no live plan row', { planActive: null }],
    ['the plan is deleted', { planDeletedAt: new Date() }],
    ['no monthly price', { priceMonthly: null }],
    ['no yearly price', { priceAnnual: null }],
    ['no monthly Stripe Price', { monthlyPriceId: null }],
    ['no yearly Stripe Price', { annualPriceId: null }],
  ] as const)('does not sell both when %s', (_why, change) => {
    const row = { ...ON_SALE, ...change };
    expect(bothBillingsOnSale(row)).toBeNull();
    expect(sellsBothBillings(row)).toBe(false);
  });

  it('a free price of 0 still counts as set', () => {
    expect(sellsBothBillings({ ...ON_SALE, priceMonthly: 0 })).toBe(true);
  });
});

describe('mirroredBilling', () => {
  const none = { pendingBillingInterval: null, pendingAmountCents: null };
  const yearly = {
    price: { unit_amount: 8000, recurring: { interval: 'year' } },
  } as Stripe.SubscriptionItem;
  const record = {
    codex_move_interval: 'month',
    codex_move_price_id: 'price_month',
    codex_move_amount: '800',
  };

  it("mirrors the item's price and interval, and leaves out what Stripe did not send", () => {
    expect(mirroredBilling(yearly, {})).toEqual({
      amountCents: 8000,
      billingInterval: 'year',
      ...none,
    });
    expect(
      mirroredBilling(
        {
          price: { unit_amount: null, recurring: { interval: 'week' } },
        } as unknown as Stripe.SubscriptionItem,
        undefined
      )
    ).toEqual(none);
    expect(mirroredBilling(undefined, null)).toEqual(none);
  });

  it('a move to monthly waiting: mirrored from the record, always written, cleared once gone', () => {
    expect(mirroredBilling(yearly, record)).toMatchObject({
      pendingBillingInterval: 'month',
      pendingAmountCents: 800,
    });
    // Stay yearly or Cancel cleared the record: the row's goes too.
    expect(mirroredBilling(yearly, { codex_move_interval: '' })).toMatchObject(
      none
    );
  });

  it('a record whose billing the item already has has landed: nothing waits', () => {
    const monthly = {
      price: { unit_amount: 800, recurring: { interval: 'month' } },
    } as Stripe.SubscriptionItem;

    expect(mirroredBilling(monthly, record)).toEqual({
      amountCents: 800,
      billingInterval: 'month',
      ...none,
    });
  });
});

describe('toUserCourseSubscription, sellsBoth', () => {
  it('says the portal sells both by the one rule, and not when its plan is withdrawn', () => {
    expect(toUserCourseSubscription(CARD_ROW).sellsBoth).toBe(true);
    expect(
      toUserCourseSubscription({ ...CARD_ROW, annualPriceId: null }).sellsBoth
    ).toBe(false);
    expect(
      toUserCourseSubscription({ ...CARD_ROW, courseOffSaleAt: new Date() })
        .sellsBoth
    ).toBe(false);
    expect(
      toUserCourseSubscription({ ...CARD_ROW, planActive: null }).sellsBoth
    ).toBe(false);
  });
});

describe('toUserCourseSubscription, in a space that is closing', () => {
  const closing = { ...CARD_ROW, orgClosingAt: new Date() };

  it('says what becomes of the plan, and offers no change of it', () => {
    expect(toUserCourseSubscription(CARD_ROW)).not.toHaveProperty(
      'closingNote'
    );
    const card = toUserCourseSubscription({
      ...closing,
      wasSetToEnd: false,
      cancelAtPeriodEnd: true,
    });
    expect(card).toMatchObject({ sellsBoth: false, canReactivate: false });
    // They cancelled after it began to close, and lose nothing by it.
    expect(card.closingNote).toContain('the days that are left are paid back');
  });

  it('says so to somebody who had cancelled before', () => {
    expect(
      toUserCourseSubscription({ ...closing, wasSetToEnd: true }).closingNote
    ).toContain('You had already cancelled');
  });
});

describe('toUserCourseSubscription, waitingBilling', () => {
  it("reads the row's waiting move, landing at this period's end; none, or half of one, is null", () => {
    const at = new Date('2027-06-01T00:00:00.000Z');
    const card = (
      pendingBillingInterval: string | null,
      pendingAmountCents: number | null
    ) =>
      toUserCourseSubscription({
        ...CARD_ROW,
        currentPeriodEnd: at,
        pendingBillingInterval,
        pendingAmountCents,
      }).waitingBilling;

    expect(card('month', 800)).toEqual({
      interval: 'month',
      amountCents: 800,
      effectiveAt: '2027-06-01T00:00:00.000Z',
    });
    expect(card(null, null)).toBeNull();
    expect(card('month', null)).toBeNull();
    expect(card('week', 800)).toBeNull();
  });
});

// ─── The service ─────────────────────────────────────────────────────────────

interface Row {
  id: string;
  stripeSubscriptionId: string;
  status: string;
  cancelAtPeriodEnd: boolean;
  disputedAt: Date | null;
  currentPeriodStart: Date;
  courseOffSaleAt: Date | null;
  courseDeletedAt: Date | null;
  planActive: boolean | null;
  planDeletedAt: Date | null;
  priceMonthly: number | null;
  priceAnnual: number | null;
  monthlyPriceId: string | null;
  annualPriceId: string | null;
}

const ROW: Row = {
  id: PLAN_ID,
  stripeSubscriptionId: 'sub_course',
  status: 'active',
  cancelAtPeriodEnd: false,
  disputedAt: null,
  currentPeriodStart: new Date((now() - 10 * DAY) * 1000),
  courseOffSaleAt: null,
  courseDeletedAt: null,
  planActive: true,
  planDeletedAt: null,
  priceMonthly: 800,
  priceAnnual: 8000,
  monthlyPriceId: 'price_month',
  annualPriceId: 'price_year',
};

const CARD_ROW = {
  id: PLAN_ID,
  status: 'active',
  billingInterval: 'year',
  amountCents: 8000,
  currentPeriodEnd: new Date((now() + 365 * DAY) * 1000),
  cancelAtPeriodEnd: false,
  disputedAt: null,
  pendingBillingInterval: null,
  pendingAmountCents: null,
  courseId: 'c1',
  courseTitle: 'Breathwork',
  courseSlug: 'breathwork',
  courseOffSaleAt: null,
  courseDeletedAt: null,
  planActive: true,
  planDeletedAt: null,
  priceMonthly: 800,
  priceAnnual: 8000,
  monthlyPriceId: 'price_month',
  annualPriceId: 'price_year',
  orgId: ORG_ID,
  orgName: 'Hollow Oak',
  orgSlug: 'hollow-oak',
  orgLogoUrl: null,
  orgClosingAt: null,
  wasSetToEnd: null,
};

/** A database whose selects answer `answers` in turn, and records writes. */
function fakeDb(answers: unknown[][]) {
  const queue = [...answers];
  const writes: unknown[] = [];
  const chain: Record<string, unknown> = {};
  for (const step of ['from', 'innerJoin', 'leftJoin', 'where', '$dynamic']) {
    chain[step] = () => chain;
  }
  chain.limit = async () => queue.shift() ?? [];
  return {
    db: {
      select: vi.fn(() => chain),
      update: vi.fn(() => ({
        set: (values: unknown) => {
          writes.push(values);
          return { where: async () => undefined };
        },
      })),
    },
    writes,
  };
}

function liveSub(
  interval: 'month' | 'year',
  extra: Partial<Stripe.Subscription> = {}
): Stripe.Subscription {
  return {
    id: 'sub_course',
    cancel_at_period_end: false,
    schedule: null,
    metadata: {},
    items: {
      data: [
        {
          id: 'si_1',
          price: {
            id: interval === 'year' ? 'price_year' : 'price_month',
            unit_amount: interval === 'year' ? 8000 : 800,
            recurring: { interval },
          },
          current_period_start: now() - 10 * DAY,
          current_period_end: now() + 20 * DAY,
        },
      ],
    },
    ...extra,
  } as unknown as Stripe.Subscription;
}

/** The schedule `from_subscription` makes: the paid year as it stands. */
const MADE = {
  id: 'sub_sched_new',
  end_behavior: 'release',
  metadata: {},
  current_phase: { start_date: 100, end_date: 200 },
  phases: [
    {
      start_date: 100,
      end_date: 200,
      items: [{ price: 'price_year', quantity: 1 }],
    },
  ],
} as unknown as Stripe.SubscriptionSchedule;

/** A waiting move to monthly's record on the subscription. */
const RECORD = {
  codex_move_interval: 'month',
  codex_move_price_id: 'price_month',
  codex_move_amount: '800',
};
const CLEARED = {
  codex_move_interval: '',
  codex_move_price_id: '',
  codex_move_amount: '',
};

const PREVIEW = {
  amount_due: 7467,
  lines: {
    data: [
      { description: 'Unused time on Breathwork', amount: -533 },
      { description: '1 × Breathwork (at £80.00 / year)', amount: 8000 },
    ],
  },
};

function build(options: {
  row?: Partial<Row> | null;
  live?: Stripe.Subscription;
  preview?: typeof PREVIEW;
  schedule?: Partial<Stripe.SubscriptionSchedule>;
  update?: () => Promise<unknown>;
  made?: Partial<Stripe.SubscriptionSchedule>;
  setSchedule?: () => Promise<unknown>;
  release?: () => Promise<unknown>;
}) {
  const row = options.row === null ? null : { ...ROW, ...options.row };
  const { db, writes } = fakeDb([row ? [row] : [], [CARD_ROW]]);
  const updated = liveSub('year');
  const stripe = {
    subscriptions: {
      retrieve: vi.fn(async () => options.live ?? liveSub('month')),
      update: vi.fn(options.update ?? (async () => updated)),
    },
    invoices: { createPreview: vi.fn(async () => options.preview ?? PREVIEW) },
    subscriptionSchedules: {
      retrieve: vi.fn(async () => ({
        id: 'sub_sched_1',
        metadata: {},
        ...options.schedule,
      })),
      release: vi.fn(options.release ?? (async () => ({}))),
      create: vi.fn(async () => ({ ...MADE, ...options.made })),
      update: vi.fn(options.setSchedule ?? (async () => ({}))),
    },
  };
  const svc = new CoursePlanBillingService(
    { db: db as never, environment: 'test' },
    stripe as unknown as Stripe
  );
  return { svc, stripe, db, writes };
}

/** The code a refusal carries: its own, or the one in its details. */
async function refusalOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    const e = error as {
      code: string;
      statusCode: number;
      context?: { code?: string };
    };
    return { status: e.statusCode, code: e.context?.code ?? e.code };
  }
  throw new Error('expected a refusal');
}

describe('CoursePlanBillingService.previewBillingChange', () => {
  it('monthly to yearly: Stripe previews a new year from now, every line shown, with a quote', async () => {
    const { svc, stripe } = build({});

    const preview = await svc.previewBillingChange(
      USER_ID,
      ORG_ID,
      PLAN_ID,
      'year'
    );

    expect(stripe.invoices.createPreview).toHaveBeenCalledWith({
      subscription: 'sub_course',
      subscription_details: {
        items: [{ id: 'si_1', price: 'price_year' }],
        proration_behavior: 'always_invoice',
        billing_cycle_anchor: { type: 'now' },
      },
    });
    expect(preview).toMatchObject({
      amountDueCents: 7467,
      prorationLineItems: [
        { description: 'Unused time on Breathwork', amountCents: -533 },
        { description: '1 × Breathwork (at £80.00 / year)', amountCents: 8000 },
      ],
      newRecurringAmountCents: 8000,
      newRecurringInterval: 'year',
      takesEffect: 'now',
    });
    expect(preview.quote).toBe(
      tierChangeQuote({
        amountDueCents: 7467,
        lineAmountsCents: [-533, 8000],
        nextBillAt: new Date(preview.nextBillAt),
      })
    );
    expect(Math.abs(preview.prorationDate - now())).toBeLessThanOrEqual(2);
    // Nothing is written by a preview.
    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
  });

  it('yearly to monthly: nothing today, the monthly price from the end of the paid year', async () => {
    const live = liveSub('year');
    const { svc, stripe } = build({ live });

    const preview = await svc.previewBillingChange(
      USER_ID,
      ORG_ID,
      PLAN_ID,
      'month'
    );

    expect(preview).toMatchObject({
      amountDueCents: 0,
      prorationLineItems: [],
      newRecurringAmountCents: 800,
      newRecurringInterval: 'month',
      takesEffect: 'period_end',
      nextBillAt: new Date(
        (live.items.data[0]?.current_period_end ?? 0) * 1000
      ).toISOString(),
    });
    expect(preview.quote).toBeUndefined();
    expect(stripe.invoices.createPreview).not.toHaveBeenCalled();
  });

  it("not the caller's, or not this org's: the list's 404, Stripe never read", async () => {
    const { svc, stripe } = build({ row: null });

    expect(
      await refusalOf(
        svc.previewBillingChange(USER_ID, ORG_ID, PLAN_ID, 'year')
      )
    ).toEqual({ status: 404, code: 'COURSE_SUBSCRIPTION_NOT_FOUND' });
    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalled();
  });

  it.each([
    ['past due', { status: 'past_due' }, 'COURSE_PLAN_PAYMENT_DUE'],
    [
      'cancelled, still open',
      { cancelAtPeriodEnd: true, status: 'cancelling' },
      'TIER_CHANGE_CANCELLING',
    ],
    ['disputed', { disputedAt: new Date() }, 'SUBSCRIPTION_DISPUTED'],
    [
      'the plan no longer sold',
      { planActive: false },
      'COURSE_PLAN_BILLING_NOT_SOLD',
    ],
    [
      'no yearly price',
      { annualPriceId: null },
      'COURSE_PLAN_BILLING_NOT_SOLD',
    ],
    [
      'the course off sale',
      { courseOffSaleAt: new Date() },
      'COURSE_PLAN_BILLING_NOT_SOLD',
    ],
  ] as const)('%s: 409 %s, Stripe never read', async (_, row, code) => {
    const { svc, stripe } = build({ row });

    expect(
      await refusalOf(
        svc.previewBillingChange(USER_ID, ORG_ID, PLAN_ID, 'year')
      )
    ).toEqual({ status: 409, code });
    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalled();
  });

  it('set to cancel at Stripe though our row lags: refused', async () => {
    const { svc } = build({
      live: liveSub('month', { cancel_at_period_end: true }),
    });

    expect(
      await refusalOf(
        svc.previewBillingChange(USER_ID, ORG_ID, PLAN_ID, 'year')
      )
    ).toEqual({ status: 409, code: 'TIER_CHANGE_CANCELLING' });
  });

  it('already billed that way: 409 COURSE_PLAN_BILLING_UNCHANGED', async () => {
    const { svc } = build({});

    expect(
      await refusalOf(
        svc.previewBillingChange(USER_ID, ORG_ID, PLAN_ID, 'month')
      )
    ).toEqual({ status: 409, code: 'COURSE_PLAN_BILLING_UNCHANGED' });
  });

  it('a schedule that is not ours: 409 SUBSCRIPTION_SCHEDULED_ELSEWHERE, nothing previewed', async () => {
    const { svc, stripe } = build({
      live: liveSub('month', { schedule: 'sub_sched_1' }),
      schedule: { metadata: { made_in: 'dashboard' } },
    });

    expect(
      await refusalOf(
        svc.previewBillingChange(USER_ID, ORG_ID, PLAN_ID, 'year')
      )
    ).toEqual({ status: 409, code: 'SUBSCRIPTION_SCHEDULED_ELSEWHERE' });
    expect(stripe.invoices.createPreview).not.toHaveBeenCalled();
  });
});

describe('CoursePlanBillingService.changeBilling, into yearly', () => {
  let shown: Awaited<
    ReturnType<CoursePlanBillingService['previewBillingChange']>
  >;

  beforeEach(async () => {
    shown = await build({}).svc.previewBillingChange(
      USER_ID,
      ORG_ID,
      PLAN_ID,
      'year'
    );
  });

  const confirm = (overrides: Record<string, unknown> = {}) => ({
    billingInterval: 'year' as const,
    prorationDate: shown.prorationDate,
    quote: shown.quote,
    newRecurringAmountCents: shown.newRecurringAmountCents,
    ...overrides,
  });

  it('re-checks the quote, then moves to yearly now and charges, and the row follows', async () => {
    const { svc, stripe, writes } = build({});

    const card = await svc.changeBilling(USER_ID, ORG_ID, PLAN_ID, confirm());

    expect(stripe.invoices.createPreview).toHaveBeenCalledTimes(1);
    expect(stripe.subscriptions.update).toHaveBeenCalledWith(
      'sub_course',
      {
        items: [{ id: 'si_1', price: 'price_year' }],
        proration_behavior: 'always_invoice',
        billing_cycle_anchor: { type: 'now' },
        payment_behavior: 'error_if_incomplete',
        metadata: {
          codex_pending_price_id: '',
          codex_pending_price_from: '',
        },
      },
      {
        idempotencyKey: `course-billing-year_${PLAN_ID}_price_year_${shown.prorationDate}`,
      }
    );
    expect(writes[0]).toMatchObject({
      billingInterval: 'year',
      amountCents: 8000,
      pendingBillingInterval: null,
      pendingAmountCents: null,
    });
    expect(card).toMatchObject({
      id: PLAN_ID,
      billingInterval: 'year',
      amountCents: 8000,
    });
  });

  it('a price saved since the preview: TIER_CHANGE_PREVIEW_EXPIRED, nothing written', async () => {
    const { svc, stripe } = build({ row: { priceAnnual: 9000 } });

    expect(
      await refusalOf(svc.changeBilling(USER_ID, ORG_ID, PLAN_ID, confirm()))
    ).toEqual({
      status: 409,
      code: 'TIER_CHANGE_PREVIEW_EXPIRED',
    });
    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
  });

  it('figures that differ now from the quote shown: refused, nothing written', async () => {
    const { svc, stripe } = build({
      preview: { ...PREVIEW, amount_due: 7470 },
    });

    expect(
      await refusalOf(svc.changeBilling(USER_ID, ORG_ID, PLAN_ID, confirm()))
    ).toEqual({
      status: 409,
      code: 'TIER_CHANGE_PREVIEW_EXPIRED',
    });
    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
  });

  it.each([
    ['older than the preview lasts', -11 * 60],
    ['from the future', 5 * 60],
    ['before this period', -11 * DAY],
  ])('a preview %s: refused before Stripe is read', async (_, shift) => {
    const { svc, stripe } = build({});

    expect(
      await refusalOf(
        svc.changeBilling(
          USER_ID,
          ORG_ID,
          PLAN_ID,
          confirm({ prorationDate: shown.prorationDate + shift })
        )
      )
    ).toEqual({ status: 409, code: 'TIER_CHANGE_PREVIEW_EXPIRED' });
    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalled();
  });

  it('in a space that is closing: refused before Stripe is read', async () => {
    const { svc, stripe, writes } = build({});
    vi.mocked(refuseShutSpace).mockRejectedValueOnce(
      new SpaceClosingError({ name: 'Hollow Oak', closedAt: null })
    );

    expect(
      await refusalOf(svc.changeBilling(USER_ID, ORG_ID, PLAN_ID, confirm({})))
    ).toEqual({ status: 409, code: 'SPACE_CLOSING' });
    expect(refuseShutSpace).toHaveBeenLastCalledWith(expect.anything(), ORG_ID);
    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  });

  it('no quote: 400, nothing written', async () => {
    const { svc, stripe } = build({});

    expect(
      await refusalOf(
        svc.changeBilling(
          USER_ID,
          ORG_ID,
          PLAN_ID,
          confirm({ quote: undefined })
        )
      )
    ).toEqual({ status: 400, code: 'VALIDATION_ERROR' });
    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
  });

  it("a declined card: 402 PAYMENT_REQUIRED, Stripe's words not returned, the row untouched", async () => {
    const { svc, writes } = build({
      update: async () => {
        throw Object.assign(new Error('Your card has insufficient funds.'), {
          statusCode: 402,
          code: 'card_declined',
        });
      },
    });

    const refusal = await svc
      .changeBilling(USER_ID, ORG_ID, PLAN_ID, confirm())
      .then(
        () => null,
        (error: unknown) => error as Error & { statusCode: number }
      );

    expect(refusal?.statusCode).toBe(402);
    expect(refusal?.message).not.toContain('insufficient');
    expect(writes).toEqual([]);
  });

  it('past due at confirm: refused, nothing written', async () => {
    const { svc, stripe } = build({ row: { status: 'past_due' } });

    expect(
      await refusalOf(svc.changeBilling(USER_ID, ORG_ID, PLAN_ID, confirm()))
    ).toEqual({
      status: 409,
      code: 'COURSE_PLAN_PAYMENT_DUE',
    });
    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
  });

  it('one of our own schedules left from an earlier change: let go before the item is written', async () => {
    const { svc, stripe } = build({
      live: liveSub('month', { schedule: 'sub_sched_1' }),
      schedule: { metadata: { codex_billing_change: 'waiting' } },
    });

    await svc.changeBilling(USER_ID, ORG_ID, PLAN_ID, confirm());

    expect(stripe.subscriptionSchedules.release).toHaveBeenCalledWith(
      'sub_sched_1',
      {},
      {
        idempotencyKey: `course-billing-release_sub_sched_1_${shown.prorationDate}`,
      }
    );
    const released =
      stripe.subscriptionSchedules.release.mock.invocationCallOrder[0] ?? 0;
    const written =
      stripe.subscriptions.update.mock.invocationCallOrder[0] ?? 0;
    expect(released).toBeLessThan(written);
  });
});

describe('CoursePlanBillingService.changeBilling, out of yearly', () => {
  const confirm = (overrides: Record<string, unknown> = {}) => ({
    billingInterval: 'month' as const,
    prorationDate: now(),
    newRecurringAmountCents: 800,
    ...overrides,
  });
  const periodEnd = (live: Stripe.Subscription) =>
    live.items.data[0]?.current_period_end ?? 0;

  it("records the move, then a schedule flips the item to monthly at the year's end; nothing charged", async () => {
    const live = liveSub('year');
    const { svc, stripe, writes } = build({ live });
    const input = confirm();
    const stamp = `${periodEnd(live)}_${input.prorationDate}`;

    await svc.changeBilling(USER_ID, ORG_ID, PLAN_ID, input);

    expect(stripe.subscriptions.update).toHaveBeenCalledTimes(1);
    expect(stripe.subscriptions.update).toHaveBeenCalledWith(
      'sub_course',
      { metadata: RECORD },
      { idempotencyKey: `course-billing-record_${PLAN_ID}_${stamp}` }
    );
    expect(stripe.subscriptionSchedules.create).toHaveBeenCalledWith(
      { from_subscription: 'sub_course' },
      { idempotencyKey: `course-billing-sched_${PLAN_ID}_${stamp}` }
    );
    expect(stripe.subscriptionSchedules.update).toHaveBeenCalledWith(
      'sub_sched_new',
      expect.objectContaining({
        end_behavior: 'release',
        metadata: expect.objectContaining({ codex_billing_change: 'waiting' }),
        phases: [
          expect.objectContaining({
            start_date: 100,
            end_date: 200,
            items: [{ price: 'price_year', quantity: 1 }],
          }),
          expect.objectContaining({
            items: [{ price: 'price_month', quantity: 1 }],
            // The record and the yearly Price's pending change both go.
            metadata: {
              ...CLEARED,
              codex_pending_price_id: '',
              codex_pending_price_from: '',
            },
          }),
        ],
      }),
      {
        idempotencyKey: `course-billing-sched-set_sub_sched_new_price_month_${stamp}`,
      }
    );
    const order = [
      stripe.subscriptions.update.mock.invocationCallOrder[0] ?? 0,
      stripe.subscriptionSchedules.create.mock.invocationCallOrder[0] ?? 0,
      stripe.subscriptionSchedules.update.mock.invocationCallOrder[0] ?? 0,
    ];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(stripe.invoices.createPreview).not.toHaveBeenCalled();
    // The row shows the move at once; its billing changes at the renewal.
    expect(writes).toEqual([
      {
        pendingBillingInterval: 'month',
        pendingAmountCents: 800,
        updatedAt: expect.any(Date),
      },
    ]);
  });

  it('a move already waiting is replaced in place: our schedule updated, none made', async () => {
    const live = liveSub('year', {
      schedule: 'sub_sched_1',
      metadata: { ...RECORD, codex_move_amount: '700' },
    });
    const { svc, stripe } = build({
      live,
      schedule: {
        ...MADE,
        id: 'sub_sched_1',
        metadata: { codex_billing_change: 'waiting' },
      },
    });

    await svc.changeBilling(USER_ID, ORG_ID, PLAN_ID, confirm());

    expect(stripe.subscriptionSchedules.create).not.toHaveBeenCalled();
    expect(stripe.subscriptionSchedules.update).toHaveBeenCalledWith(
      'sub_sched_1',
      expect.objectContaining({ end_behavior: 'release' }),
      expect.anything()
    );
  });

  it('needs no quote; a monthly price saved since the preview is refused, nothing written', async () => {
    const { svc, stripe, writes } = build({ live: liveSub('year') });

    expect(
      await refusalOf(
        svc.changeBilling(
          USER_ID,
          ORG_ID,
          PLAN_ID,
          confirm({ newRecurringAmountCents: 900 })
        )
      )
    ).toEqual({ status: 409, code: 'TIER_CHANGE_PREVIEW_EXPIRED' });
    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
    expect(stripe.subscriptionSchedules.create).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  });

  it('set to cancel since our read: the schedule let go, the cancel and record put back, refused', async () => {
    const live = liveSub('year');
    const { svc, stripe } = build({ live, made: { end_behavior: 'cancel' } });

    expect(
      await refusalOf(svc.changeBilling(USER_ID, ORG_ID, PLAN_ID, confirm()))
    ).toEqual({ status: 409, code: 'TIER_CHANGE_CANCELLING' });
    expect(stripe.subscriptionSchedules.release).toHaveBeenCalledWith(
      'sub_sched_new',
      {},
      { idempotencyKey: 'course-billing-undo-cancelled_sub_sched_new' }
    );
    expect(stripe.subscriptions.update).toHaveBeenLastCalledWith(
      'sub_course',
      { cancel_at_period_end: true, metadata: CLEARED },
      { idempotencyKey: 'course-billing-recancel_sub_sched_new' }
    );
    expect(stripe.subscriptionSchedules.update).not.toHaveBeenCalled();
  });

  it('set to cancel, and the cancel cannot be put back: support told, the error stands, no record-only undo', async () => {
    const live = liveSub('year');
    const { svc, stripe } = build({
      live,
      made: { end_behavior: 'cancel' },
      update: async (...args: unknown[]) => {
        const options = args[2] as { idempotencyKey?: string } | undefined;
        if (options?.idempotencyKey?.startsWith('course-billing-recancel_')) {
          throw new Error('stripe is down');
        }
        return live;
      },
    });
    const alert = vi.spyOn(
      (svc as unknown as { obs: { error: (m: string) => void } }).obs,
      'error'
    );

    await expect(
      svc.changeBilling(USER_ID, ORG_ID, PLAN_ID, confirm())
    ).rejects.toThrow();

    expect(alert).toHaveBeenCalledWith(
      expect.stringContaining('course_billing.cancel_restore_failed'),
      expect.objectContaining({
        errorId: expect.any(String),
        stripeSubscriptionId: 'sub_course',
        stripeScheduleId: 'sub_sched_new',
      })
    );
    // The put-back was the last write: not followed by the metadata-only undo.
    expect(stripe.subscriptions.update).toHaveBeenLastCalledWith(
      'sub_course',
      { cancel_at_period_end: true, metadata: CLEARED },
      { idempotencyKey: 'course-billing-recancel_sub_sched_new' }
    );
    expect(stripe.subscriptionSchedules.update).not.toHaveBeenCalled();
  });

  it('the schedule cannot be set: the one made is let go, the record put back, the error stands', async () => {
    const live = liveSub('year');
    const { svc, stripe, writes } = build({
      live,
      setSchedule: async () => {
        throw new Error('stripe is down');
      },
    });
    const input = confirm();

    await expect(
      svc.changeBilling(USER_ID, ORG_ID, PLAN_ID, input)
    ).rejects.toThrow();

    expect(stripe.subscriptionSchedules.release).toHaveBeenCalledWith(
      'sub_sched_new',
      {},
      { idempotencyKey: 'course-billing-undo-sched_sub_sched_new' }
    );
    expect(stripe.subscriptions.update).toHaveBeenLastCalledWith(
      'sub_course',
      { metadata: CLEARED },
      {
        idempotencyKey: `course-billing-undo_${PLAN_ID}_${periodEnd(live)}_${input.prorationDate}`,
      }
    );
    // Nothing waits, so the row never says it does.
    expect(writes).toEqual([]);
  });

  it('the half-made schedule cannot be let go either: the record stays beside it, support told', async () => {
    const { svc, stripe } = build({
      live: liveSub('year'),
      setSchedule: async () => {
        throw new Error('stripe is down');
      },
      release: async () => {
        throw new Error('still down');
      },
    });
    const alert = vi.spyOn(
      (svc as unknown as { obs: { error: (m: string) => void } }).obs,
      'error'
    );

    await expect(
      svc.changeBilling(USER_ID, ORG_ID, PLAN_ID, confirm())
    ).rejects.toThrow();

    // Only the record's write: it is not put back, so the schedule reads as ours.
    expect(stripe.subscriptions.update).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith(
      expect.stringContaining('course_billing.undo_release_failed'),
      expect.objectContaining({ stripeScheduleId: 'sub_sched_new' })
    );
  });
});

describe('CoursePlanBillingService.keepCurrentBilling', () => {
  it('a move to monthly waits: our schedule let go, then the record cleared; the card answers', async () => {
    const live = liveSub('year', { schedule: 'sub_sched_1', metadata: RECORD });
    const { svc, stripe, writes } = build({
      live,
      schedule: { metadata: { codex_billing_change: 'waiting' } },
    });

    const card = await svc.keepCurrentBilling(USER_ID, ORG_ID, PLAN_ID);

    expect(writes).toEqual([
      {
        pendingBillingInterval: null,
        pendingAmountCents: null,
        updatedAt: expect.any(Date),
      },
    ]);

    expect(stripe.subscriptionSchedules.release).toHaveBeenCalledWith(
      'sub_sched_1',
      {},
      { idempotencyKey: 'course-billing-keep_sub_sched_1' }
    );
    expect(stripe.subscriptions.update).toHaveBeenCalledWith(
      'sub_course',
      { metadata: CLEARED },
      {
        idempotencyKey: `course-billing-keep-record_${PLAN_ID}_sub_sched_1_${live.items.data[0]?.current_period_end}`,
      }
    );
    const released =
      stripe.subscriptionSchedules.release.mock.invocationCallOrder[0] ?? 0;
    const cleared =
      stripe.subscriptions.update.mock.invocationCallOrder[0] ?? 0;
    expect(released).toBeLessThan(cleared);
    expect(card).toMatchObject({ id: PLAN_ID, billingInterval: 'year' });
  });

  it('nothing waiting: nothing written, the card answers', async () => {
    const { svc, stripe } = build({ live: liveSub('year') });

    const card = await svc.keepCurrentBilling(USER_ID, ORG_ID, PLAN_ID);

    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
    expect(stripe.subscriptionSchedules.release).not.toHaveBeenCalled();
    expect(card).toMatchObject({ id: PLAN_ID });
  });

  it('allowed while a payment is due or set to cancel: it only takes a change away', async () => {
    for (const row of [{ status: 'past_due' }, { cancelAtPeriodEnd: true }]) {
      const { svc, stripe } = build({
        row,
        live: liveSub('year', { metadata: RECORD }),
      });

      await svc.keepCurrentBilling(USER_ID, ORG_ID, PLAN_ID);

      expect(stripe.subscriptions.update).toHaveBeenCalledWith(
        'sub_course',
        { metadata: CLEARED },
        expect.anything()
      );
    }
  });

  it("not the caller's, or not this org's: the list's 404, Stripe never read", async () => {
    const { svc, stripe, writes } = build({ row: null });

    expect(
      await refusalOf(svc.keepCurrentBilling(USER_ID, ORG_ID, PLAN_ID))
    ).toMatchObject({ status: 404 });
    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  });

  it('the row cannot follow: the move is still called off, the card answers, support is told', async () => {
    const { svc, stripe, db } = build({
      live: liveSub('year', { metadata: RECORD }),
    });
    db.update.mockImplementationOnce(() => {
      throw new Error('connection reset');
    });
    const alert = vi.spyOn(
      (svc as unknown as { obs: { error: (m: string) => void } }).obs,
      'error'
    );

    const card = await svc.keepCurrentBilling(USER_ID, ORG_ID, PLAN_ID);

    expect(stripe.subscriptions.update).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith(
      expect.stringContaining('the webhook will'),
      expect.objectContaining({ courseSubscriptionId: PLAN_ID })
    );
    expect(card).toMatchObject({ id: PLAN_ID });
  });

  it('a schedule that is not ours: 409 SUBSCRIPTION_SCHEDULED_ELSEWHERE, nothing written', async () => {
    const { svc, stripe } = build({
      live: liveSub('year', { schedule: 'sub_sched_1' }),
      schedule: { metadata: { made_in: 'dashboard' } },
    });

    expect(
      await refusalOf(svc.keepCurrentBilling(USER_ID, ORG_ID, PLAN_ID))
    ).toEqual({ status: 409, code: 'SUBSCRIPTION_SCHEDULED_ELSEWHERE' });
    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
  });
});
