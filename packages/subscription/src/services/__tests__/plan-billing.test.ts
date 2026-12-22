/**
 * Your membership's Stripe reads (Codex-4mxee.10.7): each plan's card, and
 * the plans' invoices as one list. Stripe is a stand-in: no call leaves the
 * process, and no database is touched.
 */
import { ValidationError } from '@codex/service-errors';
import type Stripe from 'stripe';
import { describe, expect, it, vi } from 'vitest';
import {
  type BillingPlanRef,
  listPlanInvoices,
  readPlanPaymentMethods,
} from '../plan-billing';

const MEMBERSHIP: BillingPlanRef = {
  kind: 'membership',
  id: '00000000-0000-4000-8000-0000000000a1',
  planName: 'Circle',
  status: 'active',
  stripeSubscriptionId: 'sub_member',
  stripeCustomerId: 'cus_1',
};
const COURSE: BillingPlanRef = {
  kind: 'course',
  id: '00000000-0000-4000-8000-0000000000c1',
  planName: 'Breathwork',
  status: 'past_due',
  stripeSubscriptionId: 'sub_course',
  stripeCustomerId: 'cus_1',
};

function card(last4: string, brand = 'visa'): Stripe.PaymentMethod {
  return {
    id: `pm_${last4}`,
    type: 'card',
    card: { brand, last4, exp_month: 4, exp_year: 2029 },
  } as unknown as Stripe.PaymentMethod;
}

// ─── Cards ───────────────────────────────────────────────────────────────────

function cardStripe(options: {
  subs: Record<string, Partial<Stripe.Subscription>>;
  customerDefault?: Stripe.PaymentMethod | null;
  customerDeleted?: boolean;
}) {
  const retrieveSub = vi.fn(async (id: string) => {
    const sub = options.subs[id];
    if (!sub) throw new Error(`no such subscription ${id}`);
    return { id, default_source: null, latest_invoice: null, ...sub };
  });
  const retrieveCustomer = vi.fn(async (id: string) =>
    options.customerDeleted
      ? { id, deleted: true }
      : {
          id,
          invoice_settings: {
            default_payment_method: options.customerDefault ?? null,
          },
        }
  );
  const stripe = {
    subscriptions: { retrieve: retrieveSub },
    customers: { retrieve: retrieveCustomer },
    paymentMethods: {
      retrieve: vi.fn(async (id: string) => card(id.slice(3))),
    },
  } as unknown as Stripe;
  return { stripe, retrieveSub, retrieveCustomer };
}

describe('readPlanPaymentMethods', () => {
  it("names each plan's own card, so two plans can pay with two cards", async () => {
    const { stripe, retrieveSub, retrieveCustomer } = cardStripe({
      subs: {
        sub_member: { default_payment_method: card('4242') },
        sub_course: { default_payment_method: card('0005', 'mastercard') },
      },
    });

    const cards = await readPlanPaymentMethods(stripe, [MEMBERSHIP, COURSE]);

    expect(cards.map((c) => [c.id, c.card?.last4, c.cardSource])).toEqual([
      [MEMBERSHIP.id, '4242', 'plan'],
      [COURSE.id, '0005', 'plan'],
    ]);
    expect(cards[1]?.card).toEqual({
      brand: 'mastercard',
      last4: '0005',
      expMonth: 4,
      expYear: 2029,
    });
    expect(retrieveSub).toHaveBeenCalledWith('sub_member', {
      expand: ['default_payment_method', 'latest_invoice'],
    });
    // Each plan has its own: the customer is never read.
    expect(retrieveCustomer).not.toHaveBeenCalled();
  });

  it("falls back to the customer's default, read once for every plan without its own", async () => {
    const { stripe, retrieveCustomer } = cardStripe({
      subs: {
        sub_member: { default_payment_method: null },
        sub_course: { default_payment_method: null },
      },
      customerDefault: card('1111'),
    });

    const cards = await readPlanPaymentMethods(stripe, [MEMBERSHIP, COURSE]);

    expect(cards.map((c) => [c.card?.last4, c.cardSource])).toEqual([
      ['1111', 'customer'],
      ['1111', 'customer'],
    ]);
    expect(retrieveCustomer).toHaveBeenCalledTimes(1);
    expect(retrieveCustomer).toHaveBeenCalledWith('cus_1', {
      expand: ['invoice_settings.default_payment_method'],
    });
  });

  it("a plan paying with something that is not a card is never shown the customer's card", async () => {
    const debit = {
      id: 'pm_debit',
      type: 'bacs_debit',
    } as unknown as Stripe.PaymentMethod;
    const { stripe, retrieveCustomer } = cardStripe({
      subs: {
        sub_member: { default_payment_method: debit },
        sub_course: { default_payment_method: null, default_source: 'src_1' },
      },
      customerDefault: card('1111'),
    });

    const cards = await readPlanPaymentMethods(stripe, [MEMBERSHIP, COURSE]);

    expect(cards.map((c) => [c.card, c.cardSource])).toEqual([
      [null, 'plan'],
      [null, 'plan'],
    ]);
    expect(retrieveCustomer).not.toHaveBeenCalled();
  });

  it('nothing on file, or a deleted customer: no card, no source', async () => {
    const empty = cardStripe({
      subs: { sub_member: { default_payment_method: null } },
      customerDefault: null,
    });
    const deleted = cardStripe({
      subs: { sub_member: { default_payment_method: null } },
      customerDeleted: true,
    });

    const [none] = await readPlanPaymentMethods(empty.stripe, [MEMBERSHIP]);
    const [gone] = await readPlanPaymentMethods(deleted.stripe, [MEMBERSHIP]);

    expect(none).toMatchObject({ card: null, cardSource: null });
    expect(gone).toMatchObject({ card: null, cardSource: null });
  });

  it('an id Stripe did not expand is read as a payment method', async () => {
    const { stripe } = cardStripe({
      subs: { sub_member: { default_payment_method: 'pm_7777' } },
    });

    const [only] = await readPlanPaymentMethods(stripe, [MEMBERSHIP]);

    expect(only?.card?.last4).toBe('7777');
  });

  it('past due: the open invoice gives the next retry; paid, or no retry left, gives none', async () => {
    const { stripe } = cardStripe({
      subs: {
        sub_member: {
          default_payment_method: card('4242'),
          latest_invoice: {
            status: 'paid',
            next_payment_attempt: null,
          } as Stripe.Invoice,
        },
        sub_course: {
          default_payment_method: card('4242'),
          latest_invoice: {
            status: 'open',
            next_payment_attempt: 1_800_000_000,
          } as Stripe.Invoice,
        },
      },
    });
    const lastTry = cardStripe({
      subs: {
        sub_course: {
          default_payment_method: card('4242'),
          latest_invoice: {
            status: 'open',
            next_payment_attempt: null,
          } as Stripe.Invoice,
        },
      },
    });

    const [member, course] = await readPlanPaymentMethods(stripe, [
      MEMBERSHIP,
      COURSE,
    ]);
    const [exhausted] = await readPlanPaymentMethods(lastTry.stripe, [COURSE]);

    expect(member?.nextAttempt).toBeNull();
    expect(course?.nextAttempt).toBe(
      new Date(1_800_000_000 * 1000).toISOString()
    );
    expect(course).toMatchObject({ kind: 'course', status: 'past_due' });
    expect(exhausted?.nextAttempt).toBeNull();
  });

  it('a move to monthly waiting for the year end is shown, dated by the renewal', async () => {
    const yearEnd = Date.UTC(2027, 5, 1) / 1000;
    const yearly = (metadata: Record<string, string>, interval = 'year') =>
      ({
        default_payment_method: card('4242'),
        metadata,
        items: {
          data: [
            { current_period_end: yearEnd, price: { recurring: { interval } } },
          ],
        },
      }) as unknown as Partial<Stripe.Subscription>;
    const record = {
      codex_move_interval: 'month',
      codex_move_price_id: 'price_monthly',
      codex_move_amount: '900',
    };
    const { stripe } = cardStripe({
      subs: { sub_member: yearly({}), sub_course: yearly(record) },
    });
    // The record still there once the item is monthly: it has landed.
    const landed = cardStripe({
      subs: { sub_course: yearly(record, 'month') },
    });
    // Half a record is no record.
    const torn = cardStripe({
      subs: { sub_course: yearly({ codex_move_interval: 'month' }) },
    });

    const [member, course] = await readPlanPaymentMethods(stripe, [
      MEMBERSHIP,
      COURSE,
    ]);
    const [afterRenewal] = await readPlanPaymentMethods(landed.stripe, [
      COURSE,
    ]);
    const [halfRecord] = await readPlanPaymentMethods(torn.stripe, [COURSE]);

    expect(member?.waitingBilling).toBeNull();
    expect(course?.waitingBilling).toEqual({
      interval: 'month',
      amountCents: 900,
      effectiveAt: '2027-06-01T00:00:00.000Z',
    });
    expect(afterRenewal?.waitingBilling).toBeNull();
    expect(halfRecord?.waitingBilling).toBeNull();
  });

  it('a Stripe failure fails the read, never a wrong card', async () => {
    const { stripe } = cardStripe({ subs: {} });

    await expect(readPlanPaymentMethods(stripe, [MEMBERSHIP])).rejects.toThrow(
      'no such subscription'
    );
  });

  it('no plans: no Stripe call', async () => {
    const { stripe, retrieveSub } = cardStripe({ subs: {} });

    expect(await readPlanPaymentMethods(stripe, [])).toEqual([]);
    expect(retrieveSub).not.toHaveBeenCalled();
  });
});

// ─── Invoices ────────────────────────────────────────────────────────────────

type Fake = Pick<
  Stripe.Invoice,
  'id' | 'created' | 'status' | 'amount_paid' | 'amount_due'
>;

function inv(
  id: string,
  created: number,
  status: Stripe.Invoice.Status = 'paid',
  amount = 1000
): Fake {
  return {
    id,
    created,
    status,
    amount_paid: status === 'paid' ? amount : 0,
    amount_due: amount,
  };
}

/**
 * Stripe's invoice list per subscription: newest first, `created.lte`,
 * `starting_after` and `limit`, with `has_more`.
 */
function invoiceStripe(bySubscription: Record<string, Fake[]>) {
  const list = vi.fn(
    async (params: {
      subscription: string;
      limit: number;
      created?: { lte: number };
      starting_after?: string;
    }) => {
      const all = (bySubscription[params.subscription] ?? [])
        .filter((i) => !params.created || i.created <= params.created.lte)
        .sort((a, b) => b.created - a.created);
      const start = params.starting_after
        ? all.findIndex((i) => i.id === params.starting_after) + 1
        : 0;
      const data = all.slice(start, start + params.limit).map((i) => ({
        ...i,
        currency: 'gbp',
        hosted_invoice_url: `https://invoice.stripe.com/${i.id}`,
        status_transitions: {
          paid_at: i.status === 'paid' ? i.created + 60 : null,
        },
      }));
      return { data, has_more: start + params.limit < all.length };
    }
  );
  return { stripe: { invoices: { list } } as unknown as Stripe, list };
}

describe('listPlanInvoices', () => {
  it("merges every plan's invoices into one list, newest first, with a cursor", async () => {
    const { stripe, list } = invoiceStripe({
      sub_member: [inv('in_m1', 100), inv('in_m2', 300), inv('in_m3', 500)],
      sub_course: [inv('in_c1', 200), inv('in_c2', 400)],
    });

    const page = await listPlanInvoices(stripe, [MEMBERSHIP, COURSE], {
      limit: 3,
    });

    expect(page.items.map((i) => i.id)).toEqual(['in_m3', 'in_c2', 'in_m2']);
    expect(page.items[1]).toEqual({
      id: 'in_c2',
      kind: 'course',
      planId: COURSE.id,
      planName: 'Breathwork',
      status: 'paid',
      amountCents: 1000,
      currency: 'gbp',
      createdAt: new Date(400_000).toISOString(),
      paidAt: new Date(460_000).toISOString(),
      receiptUrl: 'https://invoice.stripe.com/in_c2',
    });
    expect(page.nextCursor).toBe('300_in_m2');
    expect(list).toHaveBeenCalledWith({ subscription: 'sub_member', limit: 4 });
  });

  it('the next page starts after the cursor and ends with no cursor', async () => {
    const { stripe, list } = invoiceStripe({
      sub_member: [inv('in_m1', 100), inv('in_m2', 300), inv('in_m3', 500)],
      sub_course: [inv('in_c1', 200), inv('in_c2', 400)],
    });

    const page = await listPlanInvoices(stripe, [MEMBERSHIP, COURSE], {
      limit: 3,
      cursor: '300_in_m2',
    });

    expect(page.items.map((i) => i.id)).toEqual(['in_c1', 'in_m1']);
    expect(page.nextCursor).toBeNull();
    expect(list).toHaveBeenCalledWith({
      subscription: 'sub_course',
      limit: 4,
      created: { lte: 300 },
    });
  });

  it('two invoices in the cursor second: the one already shown is not shown again', async () => {
    const { stripe } = invoiceStripe({
      sub_member: [inv('in_a', 300), inv('in_old', 100)],
      sub_course: [inv('in_b', 300)],
    });

    const first = await listPlanInvoices(stripe, [MEMBERSHIP, COURSE], {
      limit: 1,
    });
    const second = await listPlanInvoices(stripe, [MEMBERSHIP, COURSE], {
      limit: 5,
      cursor: first.nextCursor ?? '',
    });

    expect(first.items.map((i) => i.id)).toEqual(['in_b']);
    expect(second.items.map((i) => i.id)).toEqual(['in_a', 'in_old']);
  });

  it('shows what was paid and what is due; never drafts, voided, uncollectible or £0', async () => {
    const { stripe } = invoiceStripe({
      sub_member: [
        inv('in_paid', 600),
        inv('in_due', 500, 'open', 899),
        inv('in_draft', 400, 'draft'),
        inv('in_void', 300, 'void'),
        inv('in_bad', 200, 'uncollectible'),
        inv('in_zero', 100, 'paid', 0),
      ],
    });

    const page = await listPlanInvoices(stripe, [MEMBERSHIP], { limit: 10 });

    expect(page.items.map((i) => [i.id, i.status, i.amountCents])).toEqual([
      ['in_paid', 'paid', 1000],
      ['in_due', 'open', 899],
    ]);
    expect(page.items[1]?.paidAt).toBeNull();
  });

  it('a plan whose first read is all hidden reads on before the merge, so the order holds', async () => {
    // The membership's newest three are drafts: its paid one at 250 must
    // still come before the course's at 200.
    const { stripe } = invoiceStripe({
      sub_member: [
        inv('in_d1', 900, 'draft'),
        inv('in_d2', 800, 'draft'),
        inv('in_d3', 700, 'draft'),
        inv('in_m', 250),
      ],
      sub_course: [inv('in_c', 200), inv('in_c0', 50)],
    });

    const page = await listPlanInvoices(stripe, [MEMBERSHIP, COURSE], {
      limit: 2,
    });

    expect(page.items.map((i) => i.id)).toEqual(['in_m', 'in_c']);
    expect(page.nextCursor).toBe('200_in_c');
  });

  it('a cursor that is not one: refused as a validation error', async () => {
    const { stripe, list } = invoiceStripe({});

    await expect(
      listPlanInvoices(stripe, [MEMBERSHIP], { limit: 6, cursor: 'in_1' })
    ).rejects.toBeInstanceOf(ValidationError);
    expect(list).not.toHaveBeenCalled();
  });

  it('no plans: an empty page, no Stripe call', async () => {
    const { stripe, list } = invoiceStripe({});

    expect(await listPlanInvoices(stripe, [], { limit: 6 })).toEqual({
      items: [],
      nextCursor: null,
    });
    expect(list).not.toHaveBeenCalled();
  });
});
