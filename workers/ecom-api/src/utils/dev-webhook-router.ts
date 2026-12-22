/**
 * Development Webhook Router
 *
 * In production, Stripe sends events to separate endpoints with per-endpoint
 * signing secrets. In local development, the Stripe CLI generates ONE signing
 * secret and forwards ALL events to ONE URL.
 *
 * This router solves that mismatch: it accepts all events on a single endpoint
 * and dispatches them to the correct handler based on event type.
 *
 * Production endpoints are unchanged — this is dev-only.
 *
 * Usage:
 *   stripe listen --forward-to http://localhost:42072/webhooks/stripe/dev
 */

import { STRIPE_EVENTS } from '@codex/constants';
import type { Context } from 'hono';
import type Stripe from 'stripe';
import { handleCheckoutCompleted } from '../handlers/checkout';
import { handleConnectWebhook } from '../handlers/connect-webhook';
import { handleCustomerWebhook } from '../handlers/customer-webhook';
import { handlePaymentWebhook } from '../handlers/payment-webhook';
import { handleSubscriptionWebhook } from '../handlers/subscription-webhook';
import type { StripeWebhookEnv } from '../types';

/** Map event type prefixes/names to handler functions */
const EVENT_ROUTES: Array<{
  match: (type: string) => boolean;
  label: string;
  handler: (
    event: Stripe.Event,
    stripe: Stripe,
    c: Context<StripeWebhookEnv>
  ) => Promise<void> | void;
}> = [
  {
    // checkout.session.completed → both purchase and subscription handlers.
    // In production Stripe sends this event to both endpoints independently;
    // each handler filters by session.mode (payment vs subscription).
    match: (type) => type === STRIPE_EVENTS.CHECKOUT_COMPLETED,
    label: 'Checkout (dual dispatch)',
    handler: async (event, stripe, c) => {
      await handleCheckoutCompleted(event, stripe, c);
      await handleSubscriptionWebhook(event, stripe, c);
    },
  },
  {
    // customer.subscription.*, invoice.*, product.* and price.* → subscription
    // handler. Production's subscription endpoint takes product.updated,
    // price.created and price.updated: a Dashboard edit to a tier's Product
    // syncs back, and a Dashboard Price is logged as drift (Codex-2hxff.24).
    match: (type) =>
      type.startsWith('customer.subscription.') ||
      type.startsWith('invoice.') ||
      type.startsWith('product.') ||
      type.startsWith('price.'),
    label: 'Subscription',
    handler: handleSubscriptionWebhook,
  },
  {
    // customer.updated → each plan with a card of its own follows a new
    // default card. Production delivers it on the subscription endpoint.
    match: (type) => type === STRIPE_EVENTS.CUSTOMER_UPDATED,
    label: 'Customer',
    handler: handleCustomerWebhook,
  },
  {
    // charge.*, refund.*, payment_intent.* and radar.* → payment handler.
    // refund.updated and refund.failed claw back a refund that settled after
    // charge.refunded, and record a failed one for support (Codex-2hxff.8).
    // radar.early_fraud_warning.created reaches it through production's
    // dispute endpoint, which logs it (Codex-2hxff.24).
    match: (type) =>
      type.startsWith('charge.') ||
      type.startsWith('refund.') ||
      type.startsWith('payment_intent.') ||
      type.startsWith('radar.'),
    label: 'Payment',
    handler: handlePaymentWebhook,
  },
  {
    // account.* → connect handler
    match: (type) => type.startsWith('account.'),
    label: 'Connect',
    handler: handleConnectWebhook,
  },
];

/**
 * Route a verified Stripe event to the correct handler.
 * Logs which handler was dispatched (or "Unhandled" if none matched).
 */
export async function routeDevWebhook(
  event: Stripe.Event,
  stripe: Stripe,
  c: Context<StripeWebhookEnv>
): Promise<void> {
  const obs = c.get('obs');

  for (const route of EVENT_ROUTES) {
    if (route.match(event.type)) {
      obs?.info(`Dev router → ${route.label} handler`, {
        type: event.type,
        id: event.id,
      });
      await route.handler(event, stripe, c);
      return;
    }
  }

  obs?.info('Dev router: no handler for event type', {
    type: event.type,
    id: event.id,
  });
}
