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
