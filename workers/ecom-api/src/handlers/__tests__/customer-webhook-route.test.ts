/**
 * The subscription endpoint's customer.updated, end to end below the
 * signature check (Codex-4mxee.10.7): the endpoint's own wrapper, the
 * handler, MembershipBillingService and the card move, with Stripe and the
 * database as stand-ins. No Stripe call leaves the process.
 */
import { STRIPE_EVENTS } from '@codex/constants';
import { MembershipBillingService } from '@codex/subscription';
import type { WebhookServices } from '@codex/worker-utils';
import { Hono } from 'hono';
import type Stripe from 'stripe';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StripeWebhookEnv } from '../../types';

vi.mock('@codex/worker-utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/worker-utils')>();
  return { ...actual, createWebhookServices: vi.fn() };
});

import { createWebhookServices } from '@codex/worker-utils';
import { createWebhookHandler } from '../../utils/webhook-handler';
import { withCustomerEvents } from '../customer-webhook';

const ME = 'cus_me';
const NEW_CARD = 'pm_new';

/** Our rows for ME: the membership select, then the course plans'. */
const MEMBERSHIPS = [
  { id: 'm1', stripeSubscriptionId: 'sub_m1', stripeCustomerId: ME },
];
const COURSE_PLANS = [
  { id: 'c1', stripeSubscriptionId: 'sub_c1', stripeCustomerId: ME },
];

function fakeDb() {
  let selects = 0;
  return {
    select: vi.fn(() => {
      const rows = selects++ % 2 === 0 ? MEMBERSHIPS : COURSE_PLANS;
      const chain = { from: () => chain, where: async () => rows };
      return chain;
    }),
  };
}

/** Stripe as it stands: each subscription's own card, and whose it is. */
function stripeStandIn(
  live: Record<string, { card: string; customer?: string }>
) {
  return {
    customers: {
      retrieve: vi.fn(async (id: string) => ({
        id,
        invoice_settings: { default_payment_method: NEW_CARD },
      })),
    },
    subscriptions: {
      retrieve: vi.fn(async (id: string) => ({
        id,
        customer: live[id]?.customer ?? ME,
        status: 'past_due',
        default_payment_method: live[id]?.card ?? null,
        default_source: null,
      })),
      update: vi.fn(async (_id: string, ..._rest: unknown[]) => ({})),
    },
  };
}

function customerUpdated(
  previous: Record<string, unknown>,
  customer = ME
): Stripe.Event {
  return {
    id: 'evt_customer',
    type: STRIPE_EVENTS.CUSTOMER_UPDATED,
    data: {
      object: {
        id: customer,
        metadata: {},
        invoice_settings: { default_payment_method: NEW_CARD },
      },
      previous_attributes: previous,
    },
  } as unknown as Stripe.Event;
}

const CHANGED = { invoice_settings: { default_payment_method: 'pm_old' } };

/** The endpoint as index.ts mounts it, after the signature check. */
function endpoint(
  event: Stripe.Event,
  stripe: ReturnType<typeof stripeStandIn>
) {
  const subscriptionHandler = vi.fn(async () => undefined);
  const obs = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const app = new Hono<StripeWebhookEnv>();
  app.post(
    '/webhooks/stripe/subscription',
    async (c, next) => {
      c.set('stripeEvent', event);
      c.set('stripe', stripe as unknown as Stripe);
      c.set('obs', obs as never);
      await next();
    },
    createWebhookHandler(
      'Subscription',
      withCustomerEvents(subscriptionHandler)
    )
  );
  const send = () =>
    app.request(
      '/webhooks/stripe/subscription',
      { method: 'POST', body: '{}' },
      { ENVIRONMENT: 'test' },
      {
        waitUntil: vi.fn(),
        passThroughOnException: vi.fn(),
      } as unknown as ExecutionContext
    );
  return { send, subscriptionHandler, obs };
}

beforeEach(() => {
  vi.clearAllMocks();
});

function servicesFor(stripe: ReturnType<typeof stripeStandIn>) {
  const membershipBilling = new MembershipBillingService(
    { db: fakeDb() as never, environment: 'test' },
    stripe as unknown as Stripe
  );
  vi.mocked(createWebhookServices).mockResolvedValue({
    services: { membershipBilling } as unknown as WebhookServices['services'],
    background: (promise) => promise,
    release: vi.fn(),
  });
}

describe('POST /webhooks/stripe/subscription, customer.updated', () => {
  it('a changed default: the membership and the course plan move onto it, 200', async () => {
    const stripe = stripeStandIn({
      sub_m1: { card: 'pm_old' },
      sub_c1: { card: 'pm_checkout' },
    });
    servicesFor(stripe);
    const { send, subscriptionHandler } = endpoint(
      customerUpdated(CHANGED),
      stripe
    );

    const res = await send();

    expect(res.status).toBe(200);
    expect(stripe.subscriptions.update).toHaveBeenCalledWith(
      'sub_m1',
      { default_payment_method: NEW_CARD },
      { idempotencyKey: `card-follow_sub_m1_${NEW_CARD}` }
    );
    expect(stripe.subscriptions.update).toHaveBeenCalledWith(
      'sub_c1',
      { default_payment_method: NEW_CARD },
      { idempotencyKey: `card-follow_sub_c1_${NEW_CARD}` }
    );
    expect(subscriptionHandler).not.toHaveBeenCalled();
  });

  it('an update that left the default alone: 200, Stripe never asked', async () => {
    const stripe = stripeStandIn({ sub_m1: { card: 'pm_old' } });
    servicesFor(stripe);
    const { send } = endpoint(
      customerUpdated({ email: 'old@example.test' }),
      stripe
    );

    expect((await send()).status).toBe(200);
    expect(createWebhookServices).not.toHaveBeenCalled();
    expect(stripe.customers.retrieve).not.toHaveBeenCalled();
    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
  });

  it('a replay: every plan is already on the card, nothing written', async () => {
    const stripe = stripeStandIn({
      sub_m1: { card: NEW_CARD },
      sub_c1: { card: NEW_CARD },
    });
    servicesFor(stripe);
    const { send } = endpoint(customerUpdated(CHANGED), stripe);

    expect((await send()).status).toBe(200);
    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
  });

  it("another customer's event never touches these rows; a subscription Stripe says is someone else's is skipped", async () => {
    const stripe = stripeStandIn({
      sub_m1: { card: 'pm_old' },
      sub_c1: { card: 'pm_old', customer: 'cus_someone_else' },
    });
    servicesFor(stripe);

    // The rows are ME's: an event for another customer reads none of them.
    const other = endpoint(customerUpdated(CHANGED, 'cus_other'), stripe);
    expect((await other.send()).status).toBe(200);
    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalled();
    expect(stripe.subscriptions.update).not.toHaveBeenCalled();

    // ME's event: the course plan Stripe says is someone else's is skipped.
    const mine = endpoint(customerUpdated(CHANGED), stripe);
    expect((await mine.send()).status).toBe(200);
    expect(stripe.subscriptions.update).toHaveBeenCalledTimes(1);
    expect(stripe.subscriptions.update).toHaveBeenCalledWith(
      'sub_m1',
      { default_payment_method: NEW_CARD },
      expect.anything()
    );
  });

  it('a failed write is logged, the other plan still moves, and Stripe is asked to retry (500)', async () => {
    const stripe = stripeStandIn({
      sub_m1: { card: 'pm_old' },
      sub_c1: { card: 'pm_old' },
    });
    stripe.subscriptions.update.mockImplementation(async (id: string) => {
      if (id === 'sub_m1') {
        throw Object.assign(new Error('connection reset'), {
          type: 'StripeConnectionError',
        });
      }
      return {};
    });
    servicesFor(stripe);
    const { send } = endpoint(customerUpdated(CHANGED), stripe);

    const res = await send();

    expect(res.status).toBe(500);
    expect(stripe.subscriptions.update).toHaveBeenCalledWith(
      'sub_c1',
      { default_payment_method: NEW_CARD },
      expect.anything()
    );
  });

  it('every other event on the endpoint goes to the subscription handler', async () => {
    const stripe = stripeStandIn({});
    const event = {
      id: 'evt_sub',
      type: STRIPE_EVENTS.SUBSCRIPTION_UPDATED,
      data: { object: { id: 'sub_x', metadata: {} } },
    } as unknown as Stripe.Event;
    const { send, subscriptionHandler } = endpoint(event, stripe);

    expect((await send()).status).toBe(200);
    expect(subscriptionHandler).toHaveBeenCalledOnce();
    expect(createWebhookServices).not.toHaveBeenCalled();
  });
});
