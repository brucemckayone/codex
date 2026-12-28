/**
 * E-commerce API Worker
 *
 * Handles e-commerce functionality including Stripe webhook events,
 * checkout session creation, and purchase management.
 *
 * Security Features:
 * - Request tracking (UUID request IDs, IP tracking, user agent)
 * - Security headers (CSP, XFO, etc.)
 * - Stripe signature verification
 * - No authentication required for webhooks (Stripe signature serves as auth)
 *
 * Webhooks are deliberately NOT rate-limited: an HMAC signature is already the
 * authentication, so a per-caller cap adds no security and can only reject a
 * legitimate Stripe retry burst (Codex-kgrdp.17).
 *
 * Configuration:
 * - enableGlobalAuth: false (webhooks use signature auth, checkout uses procedure())
 */

import {
  createEnvValidationMiddleware,
  createKvCheck,
  createWorker,
  standardDatabaseCheck,
} from '@codex/worker-utils';
import { handleCheckoutCompleted } from './handlers/checkout';
import { handleConnectWebhook } from './handlers/connect-webhook';
import { withCustomerEvents } from './handlers/customer-webhook';
import { handlePaymentWebhook } from './handlers/payment-webhook';
import { dispatchScheduled } from './handlers/payouts-sweep';
import { handleSubscriptionWebhook } from './handlers/subscription-webhook';
import { verifyStripeSignature } from './middleware/verify-signature';
import agreements from './routes/agreements';
import checkout from './routes/checkout';
import connect from './routes/connect';
import courseMonetisation from './routes/course-monetisation';
import courses from './routes/courses';
import fees from './routes/fees';
import portalPublish from './routes/portal-publish';
import purchases from './routes/purchases';
import sales from './routes/sales';
import spaceClosing from './routes/space-closing';
import subscriptions from './routes/subscriptions';
import { isDevEnvironment } from './utils/dev-env-guard';
import { routeDevWebhook } from './utils/dev-webhook-router';
import { createWebhookHandler } from './utils/webhook-handler';

// ============================================================================
// Application Setup
// ============================================================================

/**
 * Create worker with standard middleware
 *
 * Configuration:
 * - enableGlobalAuth: false (webhooks don't use session auth)
 * - healthCheck: database and KV checks
 */
const app = createWorker({
  serviceName: 'ecom-api',
  version: '1.0.0',
  enableGlobalAuth: false,
  healthCheck: {
    checkDatabase: standardDatabaseCheck,
    // RATE_LIMIT_KV is gone: nothing in this worker counts in KV any more.
    checkKV: createKvCheck(['AUTH_SESSION_KV']),
  },
});

// ============================================================================
// Environment Validation
// ============================================================================

/**
 * Environment validation
 * Validates required environment variables on first request
 * Runs once per worker instance (not per request)
 */
app.use(
  '*',
  createEnvValidationMiddleware({
    required: [
      'DATABASE_URL',
      'STRIPE_SECRET_KEY',
      'STRIPE_WEBHOOK_SECRET_BOOKING',
      'STRIPE_WEBHOOK_SECRET_PAYMENT',
      'STRIPE_WEBHOOK_SECRET_SUBSCRIPTION',
      'STRIPE_WEBHOOK_SECRET_CONNECT',
    ],
    optional: [
      'ENVIRONMENT',
      'WEB_APP_URL',
      // No API_URL: env.production declares none, and its one reader, a CORS
      // exact-match origin, never matches an absent value (Codex-2hxff.24).
      // Dispute webhook is handled by handlePaymentWebhook (Codex-sxu5a) —
      // in production the endpoint has its own signing secret; in dev the
      // dev router forwards all `charge.*` events to the payment handler.
      'STRIPE_WEBHOOK_SECRET_DISPUTE',
      // Optional at boot so a worker that never opens a portal still starts;
      // createPortalSession refuses without it (Codex-2hxff.4).
      'STRIPE_PORTAL_CONFIGURATION_ID',
    ],
  })
);

// ============================================================================
// API Routes
// ============================================================================

/**
 * Checkout routes
 * Handles Stripe Checkout session creation for purchases
 */
app.route('/checkout', checkout);

/**
 * Purchase routes
 * Handles purchase listing and retrieval for customers
 */
app.route('/purchases', purchases);

/**
 * Sales routes (studio Sales ledger — Codex-1csms)
 * Org-scoped inverse of /purchases for studio operators.
 */
app.route('/sales', sales);

/**
 * Subscription routes
 * Handles subscription checkout, management, and queries
 */
app.route('/subscriptions', subscriptions);

/**
 * Course monetization routes (Codex-2pryk WP-6)
 * Public course offer read (three §7 access paths + viewer entitlement).
 */
app.route('/courses', courses);

/**
 * Studio course-monetisation routes (Codex-2pryk.2.4.1)
 * Org-guarded WRITE side of the §7 paths: subscription-plan upsert/withdraw and
 * the exact tier-access set. Mounted on a prefix of its own — NOT under
 * `/courses`, which is the public `auth: 'optional'` offer read.
 */
app.route('/studio/courses', courseMonetisation);

/**
 * The portal maker's publish.
 */
app.route('/studio/portals', portalPublish);

/** Closing a space: `/studio/space/closing`, its owner's alone. */
app.route('/studio/space/closing', spaceClosing);

/**
 * Connect routes
 * Handles Stripe Connect onboarding and account management
 */
app.route('/connect', connect);

/**
 * Agreements routes (Codex-hqke2 — WP-3 of Codex-nk4km)
 * Revenue-share negotiation state machine over @codex/agreements
 * AgreementService. Propose / accept / decline / counter / withdraw /
 * terminate / list / threads.
 */
app.route('/agreements', agreements);

/**
 * Fee routes (Codex-2hxff.33)
 * The caller's upcoming fee rises, for the Studio's fee note.
 */
app.route('/fees', fees);

// ============================================================================
// Webhook Endpoints
// ============================================================================

/**
 * Payment events webhook
 * Handles: payment_intent.*, charge.*
 */
app.post(
  '/webhooks/stripe/payment',
  verifyStripeSignature(),
  createWebhookHandler('Payment', handlePaymentWebhook)
);

/**
 * Subscription events webhook
 * Handles: customer.subscription.*, invoice.*, product.updated, price.created,
 * price.updated, and customer.updated (a new default card: each plan with a
 * card of its own follows it, handlers/customer-webhook.ts)
 */
app.post(
  '/webhooks/stripe/subscription',
  verifyStripeSignature(),
  createWebhookHandler(
    'Subscription',
    withCustomerEvents(handleSubscriptionWebhook)
  )
);

/**
 * Connect events webhook
 * Handles: account.*, capability.*, person.*
 */
app.post(
  '/webhooks/stripe/connect',
  verifyStripeSignature(),
  createWebhookHandler('Connect', handleConnectWebhook)
);

/**
 * Booking events webhook
 * Handles: checkout.session.completed
 */
app.post(
  '/webhooks/stripe/booking',
  verifyStripeSignature(),
  createWebhookHandler('Booking', handleCheckoutCompleted)
);

/**
 * Dispute events webhook (via handlePaymentWebhook — Codex-sxu5a,
 * Codex-2hxff.9): charge.dispute.created, .updated, .closed,
 * .funds_withdrawn and .funds_reinstated record the dispute and act on its
 * status (docs/payments/dispute-record.md). radar.early_fraud_warning.* is
 * still logging-only, through the switch's `default` branch.
 */
app.post(
  '/webhooks/stripe/dispute',
  verifyStripeSignature(),
  createWebhookHandler('Dispute', handlePaymentWebhook)
);

// ============================================================================
// Development Webhook Router
// ============================================================================

/**
 * Dev-only catch-all webhook endpoint
 *
 * The Stripe CLI generates ONE signing secret and forwards ALL events to ONE URL.
 * In production, each endpoint has its own secret configured in the Stripe Dashboard.
 * This endpoint routes events to the correct handler by type.
 *
 * Uses STRIPE_WEBHOOK_SECRET_BOOKING as the signing secret (set all secrets
 * to the same CLI-generated value in .dev.vars for this to work).
 *
 * Usage: stripe listen --forward-to http://localhost:42072/webhooks/stripe/dev
 */
app.post(
  '/webhooks/stripe/dev',
  (c, next) => {
    if (!isDevEnvironment(c.env.ENVIRONMENT)) {
      return c.json(
        { error: { code: 'NOT_FOUND', message: 'Not found' } },
        404
      );
    }
    return next();
  },
  verifyStripeSignature(),
  createWebhookHandler('Dev', routeDevWebhook)
);

// ============================================================================
// Worker Entry Point
// ============================================================================

/**
 * Default export — Cloudflare Worker entry point.
 *
 * Exposes both:
 *   - `fetch` : HTTP requests (routes + webhooks above)
 *   - `scheduled` : cron triggers (see wrangler.jsonc → triggers.crons).
 *      Currently dispatches the payouts sweep (Codex-vv77x), colocated
 *      here so the Stripe cron lives alongside the Stripe webhooks.
 */
export default {
  fetch: app.fetch,
  scheduled: dispatchScheduled,
};
