/**
 * MembershipBillingService's receipt read (Codex-4mxee.10.7), Stripe side:
 * what a purchase's PaymentIntent gives, and the 404s. The database is a
 * stand-in that answers the one scoped select; the scoping itself (another
 * person's, another org's) is membership-billing-service.integration.test.ts,
 * against a real database. No Stripe call leaves the process.
 */
import { NotFoundError } from '@codex/service-errors';
import type Stripe from 'stripe';
import { describe, expect, it, vi } from 'vitest';
import { MembershipBillingService } from '../membership-billing-service';

const PURCHASE_ID = '22222222-2222-4222-9222-222222222222';
const USER_ID = 'buyerusid99999999999999999999';
const ORG_ID = '323e4567-e89b-12d3-a456-426614174002';

/** A database whose one select answers `rows`. */
function dbAnswering(rows: { paymentIntentId: string | null }[]) {
  const chain = {
    from: () => chain,
    where: () => chain,
    limit: async () => rows,
  };
  return { select: vi.fn(() => chain) };
}

function service(
  rows: { paymentIntentId: string | null }[],
  intent?: Partial<Stripe.PaymentIntent>
) {
  const retrieve = vi.fn(async () => intent as Stripe.PaymentIntent);
  const stripe = { paymentIntents: { retrieve } } as unknown as Stripe;
  const db = dbAnswering(rows);
  const svc = new MembershipBillingService(
    { db: db as never, environment: 'test' },
    stripe
  );
  return { svc, retrieve, db };
}

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(NotFoundError);
    return (error as NotFoundError & { context?: { code?: string } }).context
      ?.code;
  }
  throw new Error('expected a NotFoundError');
};

describe('MembershipBillingService.getPurchaseReceipt', () => {
  it("answers with the charge's own receipt", async () => {
    const { svc, retrieve } = service([{ paymentIntentId: 'pi_1' }], {
      latest_charge: {
        id: 'ch_1',
        receipt_url: 'https://pay.stripe.com/receipts/ch_1',
      } as Stripe.Charge,
    });

    await expect(
      svc.getPurchaseReceipt(PURCHASE_ID, USER_ID, ORG_ID)
    ).resolves.toEqual({ receiptUrl: 'https://pay.stripe.com/receipts/ch_1' });
    expect(retrieve).toHaveBeenCalledWith('pi_1', {
      expand: ['latest_charge'],
    });
  });

  it('no row for the caller at that org: PURCHASE_NOT_FOUND, Stripe never asked', async () => {
    const { svc, retrieve } = service([]);

    expect(
      await codeOf(svc.getPurchaseReceipt(PURCHASE_ID, USER_ID, ORG_ID))
    ).toBe('PURCHASE_NOT_FOUND');
    expect(retrieve).not.toHaveBeenCalled();
  });

  it('nothing was charged (no PaymentIntent): RECEIPT_NOT_FOUND', async () => {
    const { svc, retrieve } = service([{ paymentIntentId: null }]);

    expect(
      await codeOf(svc.getPurchaseReceipt(PURCHASE_ID, USER_ID, ORG_ID))
    ).toBe('RECEIPT_NOT_FOUND');
    expect(retrieve).not.toHaveBeenCalled();
  });

  it.each([
    ['no charge yet', { latest_charge: null }],
    ['a charge Stripe did not expand', { latest_charge: 'ch_1' }],
    [
      'a charge with no receipt',
      { latest_charge: { id: 'ch_1', receipt_url: null } as Stripe.Charge },
    ],
  ])('%s: RECEIPT_NOT_FOUND', async (_, intent) => {
    const { svc } = service(
      [{ paymentIntentId: 'pi_1' }],
      intent as Partial<Stripe.PaymentIntent>
    );

    expect(
      await codeOf(svc.getPurchaseReceipt(PURCHASE_ID, USER_ID, ORG_ID))
    ).toBe('RECEIPT_NOT_FOUND');
  });
});

describe('MembershipBillingService.followCustomerCard', () => {
  const CUSTOMER = 'cus_me';

  /** A database whose two selects (memberships, then course plans) answer. */
  function dbWith(memberships: unknown[], coursePlans: unknown[]) {
    const answers = [memberships, coursePlans];
    return {
      select: vi.fn(() => {
        const rows = answers.shift() ?? [];
        const chain = { from: () => chain, where: async () => rows };
        return chain;
      }),
    };
  }

  function build(
    customer: Record<string, unknown>,
    memberships: unknown[] = [],
    coursePlans: unknown[] = []
  ) {
    const stripe = {
      customers: { retrieve: vi.fn(async () => customer) },
      subscriptions: {
        retrieve: vi.fn(async (id: string) => ({
          id,
          customer: CUSTOMER,
          status: 'past_due',
          default_payment_method: 'pm_old',
          default_source: null,
        })),
        update: vi.fn(async (_id: string, ..._rest: unknown[]) => ({})),
      },
    };
    const db = dbWith(memberships, coursePlans);
    const svc = new MembershipBillingService(
      { db: db as never, environment: 'test' },
      stripe as unknown as Stripe
    );
    return { svc, stripe, db };
  }

  const row = (id: string) => ({
    id,
    stripeSubscriptionId: `sub_${id}`,
    stripeCustomerId: CUSTOMER,
  });

  it("moves the customer's membership and course plans onto the default read live", async () => {
    const { svc, stripe } = build(
      { id: CUSTOMER, invoice_settings: { default_payment_method: 'pm_new' } },
      [row('m1')],
      [row('c1')]
    );

    const result = await svc.followCustomerCard(CUSTOMER);

    expect(stripe.customers.retrieve).toHaveBeenCalledWith(CUSTOMER);
    expect(result).toEqual({ moved: ['m1', 'c1'], unchanged: [], failed: [] });
    expect(stripe.subscriptions.update).toHaveBeenCalledWith(
      'sub_c1',
      { default_payment_method: 'pm_new' },
      { idempotencyKey: 'card-follow_sub_c1_pm_new' }
    );
  });

  it('an expanded default is read by its id', async () => {
    const { svc, stripe } = build(
      {
        id: CUSTOMER,
        invoice_settings: { default_payment_method: { id: 'pm_new' } },
      },
      [row('m1')]
    );

    await svc.followCustomerCard(CUSTOMER);

    expect(stripe.subscriptions.update).toHaveBeenCalledWith(
      'sub_m1',
      { default_payment_method: 'pm_new' },
      expect.anything()
    );
  });

  it.each([
    ['the default was removed', { id: CUSTOMER, invoice_settings: {} }],
    ['the customer was deleted', { id: CUSTOMER, deleted: true }],
  ])('%s: no plan read, nothing written', async (_, customer) => {
    const { svc, stripe, db } = build(customer, [row('m1')]);

    expect(await svc.followCustomerCard(CUSTOMER)).toEqual({
      moved: [],
      unchanged: [],
      failed: [],
    });
    expect(db.select).not.toHaveBeenCalled();
    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
  });

  it('a failed write is logged with its plan, the others still move, then the call fails so the event comes again', async () => {
    const { svc, stripe } = build(
      { id: CUSTOMER, invoice_settings: { default_payment_method: 'pm_new' } },
      [row('m1')],
      [row('c1')]
    );
    const down = Object.assign(new Error('stripe is down'), {
      type: 'StripeConnectionError',
    });
    stripe.subscriptions.update.mockImplementation(async (id: string) => {
      if (id === 'sub_m1') throw down;
      return {};
    });
    const alert = vi.spyOn(
      (svc as unknown as { obs: { error: (m: string) => void } }).obs,
      'error'
    );

    const failure = await svc.followCustomerCard(CUSTOMER).then(
      () => null,
      (error: unknown) => error as { cause?: unknown }
    );

    expect(stripe.subscriptions.update).toHaveBeenCalledWith(
      'sub_c1',
      { default_payment_method: 'pm_new' },
      expect.anything()
    );
    expect(alert).toHaveBeenCalledWith(
      expect.stringContaining('billing.plan_card_follow_failed'),
      expect.objectContaining({
        kind: 'membership',
        planId: 'm1',
        stripeSubscriptionId: 'sub_m1',
      })
    );
    // Wrapped by the service; the webhook judges the retry on what it holds.
    expect(failure).not.toBeNull();
    expect(failure?.cause).toBeInstanceOf(AggregateError);
  });
});
