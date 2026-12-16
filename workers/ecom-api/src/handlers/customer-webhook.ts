/**
 * customer.updated (Codex-4mxee.10.7): Change card reaches every plan.
 *
 * The billing portal's card update sets only the customer's
 * `invoice_settings.default_payment_method`, so a plan bought with a card of
 * its own kept charging the old one (Stripe:
 * customer-management/integrate-customer-portal, customer.updated: "check
 * the subscription's default_payment_method"). When the event says the
 * default changed, each live plan of that customer is moved onto it
 * (MembershipBillingService.followCustomerCard, which reads the default
 * live). Any other change to the customer (an email, an address) is
 * acknowledged and does nothing.
 *
 * Delivered on the subscription endpoint (`withCustomerEvents`): the event
 * is about what the customer's plans pay with. Production's endpoint must be
 * subscribed to `customer.updated` in the Stripe Dashboard.
 */

import { STRIPE_EVENTS } from '@codex/constants';
import { createWebhookServices } from '@codex/worker-utils';
import type { Context } from 'hono';
import type Stripe from 'stripe';
import type { StripeWebhookEnv } from '../types';

type WebhookHandler = (
  event: Stripe.Event,
  stripe: Stripe,
  c: Context<StripeWebhookEnv>
) => Promise<void>;

/**
 * The customer whose default card this event changed, or null: another
 * event, or a customer.updated that left the default alone.
 */
export function customerWithNewDefault(event: Stripe.Event): string | null {
  if (event.type !== STRIPE_EVENTS.CUSTOMER_UPDATED) return null;
  const previous = event.data.previous_attributes as
    | { invoice_settings?: Record<string, unknown> | null }
    | undefined;
  const settings = previous?.invoice_settings;
  if (!settings || !('default_payment_method' in settings)) return null;
  return (event.data.object as Stripe.Customer).id;
}

export async function handleCustomerWebhook(
  event: Stripe.Event,
  stripe: Stripe,
  c: Context<StripeWebhookEnv>
): Promise<void> {
  const obs = c.get('obs');
  const customerId = customerWithNewDefault(event);
  if (!customerId) {
    obs?.info('Customer updated without a new default card: nothing to do', {
      type: event.type,
      id: event.id,
    });
    return;
  }
  const { services, release } = await createWebhookServices(
    c.env,
    c.executionCtx,
    { obs, stripe }
  );
  try {
    await services.membershipBilling.followCustomerCard(customerId);
  } finally {
    release();
  }
}

/** The subscription endpoint's handler, with customer.updated sent here. */
export function withCustomerEvents(handler: WebhookHandler): WebhookHandler {
  return (event, stripe, c) =>
    event.type === STRIPE_EVENTS.CUSTOMER_UPDATED
      ? handleCustomerWebhook(event, stripe, c)
      : handler(event, stripe, c);
}
