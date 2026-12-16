/**
 * Change card reaches every plan (Codex-4mxee.10.7): a plan with a card of
 * its own is moved onto the customer's new default. Stripe is a stand-in: no
 * call leaves the process.
 */
import type Stripe from 'stripe';
import { describe, expect, it, vi } from 'vitest';
import {
  type CardFollowPlan,
  followCustomerDefault,
} from '../plan-card-follow';

const CUSTOMER = 'cus_me';
const NEW_CARD = 'pm_new';

const plan = (
  id: string,
  overrides: Partial<CardFollowPlan> = {}
): CardFollowPlan => ({
  kind: 'course',
  id,
  stripeSubscriptionId: `sub_${id}`,
  stripeCustomerId: CUSTOMER,
  ...overrides,
});

function stripeWith(
  subs: Record<string, Partial<Stripe.Subscription>>,
  update: () => Promise<unknown> = async () => ({})
) {
  const stripe = {
    subscriptions: {
      retrieve: vi.fn(async (id: string) => {
        const sub = subs[id];
        if (!sub) throw new Error(`no such subscription ${id}`);
        return {
          id,
          customer: CUSTOMER,
          status: 'active',
          default_payment_method: null,
          default_source: null,
          ...sub,
        };
      }),
      update: vi.fn(update),
    },
  };
  return { stripe, client: stripe as unknown as Stripe };
}

const follow = (client: Stripe, plans: CardFollowPlan[]) =>
  followCustomerDefault(client, {
    customerId: CUSTOMER,
    paymentMethodId: NEW_CARD,
    plans,
  });

describe('followCustomerDefault', () => {
  it("a plan paying with its own old card is moved onto the customer's new default", async () => {
    const { stripe, client } = stripeWith({
      sub_a: { default_payment_method: 'pm_old' },
    });

    const result = await follow(client, [plan('a', { kind: 'membership' })]);

    expect(stripe.subscriptions.update).toHaveBeenCalledWith(
      'sub_a',
      { default_payment_method: NEW_CARD },
      { idempotencyKey: `card-follow_sub_a_${NEW_CARD}` }
    );
    expect(result).toEqual({ moved: ['a'], unchanged: [] });
  });

  it('an expanded card, or a legacy source, is its own card too', async () => {
    const { stripe, client } = stripeWith({
      sub_a: {
        default_payment_method: {
          id: 'pm_old',
        } as unknown as Stripe.PaymentMethod,
      },
      sub_b: { default_source: 'card_legacy' },
    });

    const result = await follow(client, [plan('a'), plan('b')]);

    expect(stripe.subscriptions.update).toHaveBeenCalledTimes(2);
    expect(result.moved).toEqual(['a', 'b']);
  });

  it("a plan with no card of its own already follows the customer's default: nothing written", async () => {
    const { stripe, client } = stripeWith({ sub_a: {} });

    const result = await follow(client, [plan('a')]);

    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
    expect(result).toEqual({ moved: [], unchanged: ['a'] });
  });

  it('a replayed event: the plan is on the new card already, nothing written', async () => {
    const { stripe, client } = stripeWith({
      sub_a: { default_payment_method: NEW_CARD },
    });

    await follow(client, [plan('a')]);

    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
  });

  it("another customer's plan is never read nor written", async () => {
    const { stripe, client } = stripeWith({
      sub_a: { default_payment_method: 'pm_old' },
    });

    const result = await follow(client, [
      plan('a', { stripeCustomerId: 'cus_someone_else' }),
    ]);

    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalled();
    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
    expect(result.unchanged).toEqual(['a']);
  });

  it("our row says this customer, Stripe's another: nothing written", async () => {
    const { stripe, client } = stripeWith({
      sub_a: { customer: 'cus_someone_else', default_payment_method: 'pm_old' },
    });

    await follow(client, [plan('a')]);

    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
  });

  it.each([
    'canceled',
    'incomplete_expired',
  ])('%s at Stripe: never billed again, nothing written', async (status) => {
    const { stripe, client } = stripeWith({
      sub_a: {
        status: status as Stripe.Subscription.Status,
        default_payment_method: 'pm_old',
      },
    });

    await follow(client, [plan('a')]);

    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
  });

  it('past due is moved: the next retry charges the new card', async () => {
    const { stripe, client } = stripeWith({
      sub_a: { status: 'past_due', default_payment_method: 'pm_old' },
    });

    await follow(client, [plan('a')]);

    expect(stripe.subscriptions.update).toHaveBeenCalledTimes(1);
  });

  it('one Stripe failure: the others are still moved, then the call rejects so the event comes again', async () => {
    const { stripe, client } = stripeWith({
      sub_a: { default_payment_method: 'pm_old' },
      sub_b: { default_payment_method: 'pm_old' },
    });
    stripe.subscriptions.update.mockRejectedValueOnce(
      new Error('stripe is down')
    );

    await expect(follow(client, [plan('a'), plan('b')])).rejects.toThrow(
      'stripe is down'
    );
    expect(stripe.subscriptions.update).toHaveBeenCalledTimes(2);
  });

  it('two failures: reported together, so a retry is judged on every one', async () => {
    const { stripe, client } = stripeWith({
      sub_a: { default_payment_method: 'pm_old' },
      sub_b: { default_payment_method: 'pm_old' },
    });
    stripe.subscriptions.update.mockRejectedValue(new Error('stripe is down'));

    const failure = await follow(client, [plan('a'), plan('b')]).catch(
      (error: unknown) => error
    );

    expect(failure).toBeInstanceOf(AggregateError);
    expect((failure as AggregateError).errors).toHaveLength(2);
  });

  it('no plans: no Stripe call', async () => {
    const { stripe, client } = stripeWith({});

    expect(await follow(client, [])).toEqual({ moved: [], unchanged: [] });
    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalled();
  });
});
