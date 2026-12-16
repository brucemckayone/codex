/**
 * customer.updated (Codex-4mxee.10.7): a new default card moves each plan
 * with a card of its own onto it; any other change to the customer does
 * nothing. The services are stand-ins: no Stripe call, no database.
 */
import { STRIPE_EVENTS } from '@codex/constants';
import type { WebhookServices } from '@codex/worker-utils';
import type { Context } from 'hono';
import type Stripe from 'stripe';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StripeWebhookEnv } from '../../types';

vi.mock('@codex/worker-utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/worker-utils')>();
  return { ...actual, createWebhookServices: vi.fn() };
});

import { createWebhookServices } from '@codex/worker-utils';
import {
  customerWithNewDefault,
  handleCustomerWebhook,
  withCustomerEvents,
} from '../customer-webhook';

const stripe = {} as Stripe;
const c = {
  get: () => undefined,
  env: {},
  executionCtx: { waitUntil: vi.fn() },
} as unknown as Context<StripeWebhookEnv>;

function customerUpdated(
  previous: Record<string, unknown>,
  id = 'cus_me'
): Stripe.Event {
  return {
    id: 'evt_1',
    type: STRIPE_EVENTS.CUSTOMER_UPDATED,
    data: {
      object: {
        id,
        invoice_settings: { default_payment_method: 'pm_new' },
      },
      previous_attributes: previous,
    },
  } as unknown as Stripe.Event;
}

const NEW_DEFAULT = {
  invoice_settings: { default_payment_method: 'pm_old' },
};

let followCustomerCard: ReturnType<typeof vi.fn>;
let release: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  followCustomerCard = vi.fn(async () => ({ moved: [], unchanged: [] }));
  release = vi.fn();
  vi.mocked(createWebhookServices).mockResolvedValue({
    services: {
      membershipBilling: { followCustomerCard },
    } as unknown as WebhookServices['services'],
    background: (promise) => promise,
    release,
  });
});

describe('customerWithNewDefault', () => {
  it('names the customer whose default card changed, a first default included', () => {
    expect(customerWithNewDefault(customerUpdated(NEW_DEFAULT))).toBe('cus_me');
    expect(
      customerWithNewDefault(
        customerUpdated({ invoice_settings: { default_payment_method: null } })
      )
    ).toBe('cus_me');
  });

  it.each([
    ['an email change', { email: 'old@example.test' }],
    ['another invoice setting', { invoice_settings: { footer: 'x' } }],
    ['no previous attributes', {}],
  ])('%s: null', (_, previous) => {
    expect(customerWithNewDefault(customerUpdated(previous))).toBeNull();
  });

  it('another event type: null', () => {
    expect(
      customerWithNewDefault({
        ...customerUpdated(NEW_DEFAULT),
        type: STRIPE_EVENTS.SUBSCRIPTION_UPDATED,
      } as Stripe.Event)
    ).toBeNull();
  });
});

describe('handleCustomerWebhook', () => {
  it('a new default card: the customer’s plans follow it, and the services are released', async () => {
    await handleCustomerWebhook(customerUpdated(NEW_DEFAULT), stripe, c);

    expect(followCustomerCard).toHaveBeenCalledWith('cus_me');
    expect(release).toHaveBeenCalledOnce();
  });

  it('only the event’s own customer is acted for', async () => {
    await handleCustomerWebhook(
      customerUpdated(NEW_DEFAULT, 'cus_other'),
      stripe,
      c
    );

    expect(followCustomerCard).toHaveBeenCalledTimes(1);
    expect(followCustomerCard).toHaveBeenCalledWith('cus_other');
  });

  it('any other change to the customer: no services opened, nothing moved', async () => {
    await handleCustomerWebhook(
      customerUpdated({ email: 'old@example.test' }),
      stripe,
      c
    );

    expect(createWebhookServices).not.toHaveBeenCalled();
    expect(followCustomerCard).not.toHaveBeenCalled();
  });

  it('a failure stands, so the endpoint can ask for a retry; the services are still released', async () => {
    followCustomerCard.mockRejectedValueOnce(new Error('stripe is down'));

    await expect(
      handleCustomerWebhook(customerUpdated(NEW_DEFAULT), stripe, c)
    ).rejects.toThrow('stripe is down');
    expect(release).toHaveBeenCalledOnce();
  });
});

describe('withCustomerEvents', () => {
  it('customer.updated goes to the customer handler, not the subscription one', async () => {
    const subscriptionHandler = vi.fn(async () => undefined);

    await withCustomerEvents(subscriptionHandler)(
      customerUpdated(NEW_DEFAULT),
      stripe,
      c
    );

    expect(followCustomerCard).toHaveBeenCalledWith('cus_me');
    expect(subscriptionHandler).not.toHaveBeenCalled();
  });

  it('every other event goes to the subscription handler unchanged', async () => {
    const subscriptionHandler = vi.fn(async () => undefined);
    const event = {
      id: 'evt_2',
      type: STRIPE_EVENTS.SUBSCRIPTION_UPDATED,
    } as unknown as Stripe.Event;

    await withCustomerEvents(subscriptionHandler)(event, stripe, c);

    expect(subscriptionHandler).toHaveBeenCalledWith(event, stripe, c);
    expect(followCustomerCard).not.toHaveBeenCalled();
  });
});
