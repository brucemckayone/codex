/**
 * Real Stripe test-mode objects for webhook round trips (Codex-2hxff.25).
 *
 * stripe-webhook.ts signs events; these helpers make the objects the events
 * describe exist in Stripe, so the handlers' own Stripe calls find them: the
 * PaymentIntent's `latest_charge`, the charge's refunds, the payee's
 * transfers. An invented `pi_test_*` id 404s there, the charge id comes back
 * null and the payouts ledger is skipped: a suite that invents ids passes
 * with no payout rows at all.
 *
 * Every object is tagged with the workers' environment. Production runs on
 * the same test-mode sandbox and receives every one of its events; it ignores
 * an object tagged with another environment (docs/payments/operations.md,
 * "The shared sandbox").
 */

import { STRIPE_ENV_METADATA_KEY, stripeEnvMetadata } from '@codex/constants';
import { createStripeClient } from '@codex/purchase';
import { waitFor } from './wait-for';

export type StripeClient = ReturnType<typeof createStripeClient>;

type CheckoutSession = Awaited<
  ReturnType<StripeClient['checkout']['sessions']['retrieve']>
>;
type Refund = Awaited<ReturnType<StripeClient['refunds']['create']>>;
type Subscription = Awaited<
  ReturnType<StripeClient['subscriptions']['retrieve']>
>;
type Invoice = Awaited<ReturnType<StripeClient['invoices']['retrieve']>>;
type Dispute = Awaited<
  ReturnType<StripeClient['disputes']['list']>
>['data'][number];

/**
 * The workers' `ENVIRONMENT` under `wrangler dev --env test` (each worker's
 * wrangler.jsonc `env.test.vars`), so the tag they write and the one these
 * helpers write are the same.
 */
export const E2E_STRIPE_ENVIRONMENT = 'test';

/**
 * A Stripe client on `STRIPE_SECRET_KEY`, refusing anything but a test-mode
 * key: these helpers create real Stripe objects. The key is never printed.
 */
export function testModeStripe(): StripeClient {
  const key = process.env.STRIPE_SECRET_KEY ?? '';
  if (!key.startsWith('sk_test_')) {
    throw new Error(
      'STRIPE_SECRET_KEY must be a test-mode key (sk_test_...): this suite creates real Stripe objects'
    );
  }
  return createStripeClient(key);
}

export interface PaidCheckoutSession {
  /** The session as Stripe sends it on `checkout.session.completed`. */
  session: CheckoutSession;
  paymentIntentId: string;
  /** `latest_charge`: the charge every payout slice of the sale is keyed on. */
  chargeId: string;
}

/**
 * Pay a Checkout Session the app created (`POST /checkout/create`), as its
 * buyer would on Stripe's page: a PaymentIntent for the session's amount and
 * customer, confirmed with Stripe's test Visa and tagged as the app tags it
 * (`payment_intent_data.metadata`, so its charge carries the tag too).
 *
 * Stripe's hosted page cannot be driven from here, so the session itself is
 * never paid in Stripe. What is returned is the session the app made, as
 * retrieved, with the fields a completed payment fills in: the handler reads
 * those and retrieves the PaymentIntent, which is real.
 *
 * `card` is another of Stripe's test cards: `DISPUTED_CARD`'s payment goes
 * through and is then disputed.
 */
export async function payCheckoutSession(
  stripe: StripeClient,
  sessionId: string,
  card = 'pm_card_visa'
): Promise<PaidCheckoutSession> {
  const open = await stripe.checkout.sessions.retrieve(sessionId);
  if (open.amount_total === null || open.currency === null) {
    throw new Error(`Checkout Session ${sessionId} has no amount or currency`);
  }

  const intent = await stripe.paymentIntents.create({
    amount: open.amount_total,
    currency: open.currency,
    ...(typeof open.customer === 'string' ? { customer: open.customer } : {}),
    payment_method: card,
    // API 2026-09-30.endive refuses `payment_method_types` here (400
    // `payment_method_types_no_longer_supported`); this keeps the
    // intent card-only, as the test card it confirms with is.
    allowed_payment_method_types: ['card'],
    confirm: true,
    metadata: stripeEnvMetadata(E2E_STRIPE_ENVIRONMENT),
  });
  const chargeId =
    typeof intent.latest_charge === 'string'
      ? intent.latest_charge
      : intent.latest_charge?.id;
  if (intent.status !== 'succeeded' || !chargeId) {
    throw new Error(
      `PaymentIntent ${intent.id} did not succeed with the test card (status ${intent.status})`
    );
  }

  return {
    session: {
      ...open,
      status: 'complete',
      payment_status: 'paid',
      payment_intent: intent.id,
    },
    paymentIntentId: intent.id,
    chargeId,
  };
}

/**
 * Refund a charge in full (no amount) or in part, as support's refund does
 * (`issueRefund`, packages/payments/src/refund.ts): tagged, so production
 * ignores the refund's own events. A card refund in test mode succeeds at
 * once; any other status fails the setup, because a pending refund is clawed
 * back only on `refund.updated`.
 */
export async function refundCharge(
  stripe: StripeClient,
  params: { chargeId: string; amountCents?: number }
): Promise<Refund> {
  const refund = await stripe.refunds.create({
    charge: params.chargeId,
    ...(params.amountCents === undefined ? {} : { amount: params.amountCents }),
    reason: 'requested_by_customer',
    metadata: stripeEnvMetadata(E2E_STRIPE_ENVIRONMENT),
  });
  if (refund.status !== 'succeeded') {
    throw new Error(
      `Refund ${refund.id} of ${params.chargeId} did not succeed (status ${refund.status})`
    );
  }
  return refund;
}

/**
 * A Connect account as the app creates one (`ConnectAccountService`,
 * packages/subscription), before its owner has been through onboarding, so
 * Stripe does not let it take charges. A refund that cancels a payee's unpaid
 * slice asks Stripe whether a transfer went out anyway (`lateTransferOf`):
 * on an invented `acct_*` id Stripe answers `resource_missing`, which the
 * ledger logs as an error for support and reads as no transfer. A real
 * account gets the answer production would. Delete it with
 * `deleteConnectAccount`.
 */
export async function createUnverifiedConnectAccount(
  stripe: StripeClient,
  userId: string
): Promise<string> {
  const account = await stripe.accounts.create({
    controller: {
      stripe_dashboard: { type: 'express' },
      fees: { payer: 'application' },
      losses: { payments: 'application' },
      requirement_collection: 'stripe',
    },
    capabilities: {
      card_payments: { requested: true },
      transfers: { requested: true },
    },
    country: 'GB',
    metadata: {
      codex_user_id: userId,
      ...stripeEnvMetadata(E2E_STRIPE_ENVIRONMENT),
    },
  });
  if (account.charges_enabled) {
    throw new Error(
      `Connect account ${account.id} can take charges before onboarding`
    );
  }
  return account.id;
}

export async function deleteConnectAccount(
  stripe: StripeClient,
  accountId: string
): Promise<void> {
  const deleted = await stripe.accounts.del(accountId);
  if (!deleted.deleted) {
    throw new Error(`Connect account ${accountId} was not deleted`);
  }
}

/** What a file made at Stripe, undone in its `afterAll`. */
export interface CleanUp {
  /** Undo this too. Said as soon as the thing exists, so a half-made run is undone as well. */
  later(step: () => Promise<unknown>): void;
  /** The last made first; one that fails does not keep the others. */
  run(): Promise<void>;
}

export function createCleanUp(): CleanUp {
  const steps: (() => Promise<unknown>)[] = [];
  return {
    later: (step) => {
      steps.push(step);
    },
    run: async () => {
      const failures: unknown[] = [];
      for (const step of steps.splice(0).reverse()) {
        await step().catch((error: unknown) => failures.push(error));
      }
      if (failures.length > 0) {
        throw new AggregateError(
          failures,
          'Not everything this file made at Stripe could be undone'
        );
      }
    },
  };
}

// ── A plan ───────────────────────────────────────────────────────────────

export interface JoinedPlan {
  /** The session as Stripe sends it on `checkout.session.completed`. */
  session: CheckoutSession;
  subscription: Subscription;
  /** Its first invoice, paid. */
  invoice: Invoice;
}

/**
 * Join a plan through the Checkout Session the app created
 * (`POST /subscriptions/checkout`), as its member would on Stripe's page: a
 * subscription to the session's price for its customer, with the metadata the
 * app has Stripe put on it (`subscription_data.metadata`: the session's own,
 * without the interval). As with `payCheckoutSession`, the session itself is
 * never paid in Stripe; the subscription and its invoice are real.
 *
 * The member is a customer with a clock of its own, so that a real renewal can
 * come (`failRenewal`). A customer gets a clock only as it is made, and the
 * app's has none: the session returned names the one with the clock.
 *
 * Both go in `cleanUp`: deleting a customer ends every plan it has, and
 * deleting a clock deletes its customer.
 */
export async function joinPlan(
  stripe: StripeClient,
  sessionId: string,
  cleanUp: CleanUp
): Promise<JoinedPlan> {
  const open = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ['line_items'],
  });
  const price = open.line_items?.data[0]?.price?.id;
  const appsCustomer = open.customer;
  if (!price || typeof appsCustomer !== 'string') {
    throw new Error(`Checkout Session ${sessionId} has no price or customer`);
  }
  cleanUp.later(() => stripe.customers.del(appsCustomer));
  const clock = await stripe.testHelpers.testClocks.create({
    frozen_time: Math.floor(Date.now() / 1000),
    name: 'e2e: a plan and its renewal',
  });
  cleanUp.later(() => stripe.testHelpers.testClocks.del(clock.id));
  const { id: customer } = await stripe.customers.create({
    test_clock: clock.id,
    metadata: stripeEnvMetadata(E2E_STRIPE_ENVIRONMENT),
  });

  const { codex_billing_interval: _interval, ...metadata } =
    open.metadata ?? {};
  const subscription = await stripe.subscriptions.create({
    customer,
    items: [{ price }],
    default_payment_method: await cardOn(stripe, customer, 'pm_card_visa'),
    metadata,
  });
  if (subscription.status !== 'active') {
    throw new Error(
      `Subscription ${subscription.id} did not start (status ${subscription.status})`
    );
  }
  return {
    session: {
      ...open,
      status: 'complete',
      payment_status: 'paid',
      customer,
      subscription: subscription.id,
    },
    subscription,
    invoice: await latestInvoice(stripe, subscription),
  };
}

const HOUR = 60 * 60;

/**
 * A renewal its card refuses. The plan gets a card that can be kept but not
 * charged, and its clock goes past the end of the period, and past the hour
 * for which Stripe keeps a renewal's invoice as a draft. Returns the unpaid
 * invoice, as on `invoice.payment_failed`.
 *
 * Moving the billing date to now would be quicker, but makes no invoice: in
 * flexible billing, which our plans are in, only `always_invoice` does, and
 * that credits the unused month against the new one
 * (https://docs.stripe.com/billing/subscriptions/billing-cycle).
 *
 * From here on the plan's own time is a month ahead of ours.
 */
export async function failRenewal(
  stripe: StripeClient,
  { id, customer, items, test_clock }: Subscription
): Promise<Invoice> {
  const periodEnd = items.data[0]?.current_period_end;
  if (!periodEnd || !test_clock) {
    throw new Error(`Subscription ${id} has no period or no clock to move`);
  }
  await stripe.subscriptions.update(id, {
    default_payment_method: await cardOn(
      stripe,
      idOf(customer),
      'pm_card_chargeCustomerFail'
    ),
  });
  const clock = idOf(test_clock);
  await stripe.testHelpers.testClocks.advance(clock, {
    frozen_time: periodEnd + 3 * HOUR,
  });
  await answerOf(
    async () => {
      const { status } = await stripe.testHelpers.testClocks.retrieve(clock);
      if (status === 'internal_failure') {
        throw new Error(`Stripe could not move the clock ${clock}`);
      }
      return status === 'ready' || undefined;
    },
    `The clock ${clock} did not arrive`,
    120_000
  );

  const overdue = await stripe.subscriptions.retrieve(id);
  const invoice = await latestInvoice(stripe, overdue);
  if (
    overdue.status !== 'past_due' ||
    invoice.status !== 'open' ||
    invoice.billing_reason !== 'subscription_cycle'
  ) {
    throw new Error(
      `After a refused renewal subscription ${id} is ${overdue.status}, and its invoice ${invoice.id} is ${invoice.status} (${invoice.billing_reason})`
    );
  }
  return invoice;
}

/** The refused renewal, paid with a card that works: the plan runs again. */
export async function payRenewal(
  stripe: StripeClient,
  { id, customer }: Subscription,
  invoice: Invoice
): Promise<Invoice> {
  const card = await cardOn(stripe, idOf(customer), 'pm_card_visa');
  await stripe.subscriptions.update(id, { default_payment_method: card });
  const paid = await stripe.invoices.pay(idOf(invoice), {
    payment_method: card,
  });
  if (paid.status !== 'paid') {
    throw new Error(`Invoice ${paid.id} is ${paid.status} after paying it`);
  }
  return paid;
}

const idOf = (object: string | { id?: string }): string => {
  const id = typeof object === 'string' ? object : object.id;
  if (!id) throw new Error('An object of Stripe without an id');
  return id;
};

/** One of Stripe's test cards, kept on the customer. */
async function cardOn(
  stripe: StripeClient,
  customer: string,
  testCard: string
): Promise<string> {
  return (await stripe.paymentMethods.attach(testCard, { customer })).id;
}

async function latestInvoice(
  stripe: StripeClient,
  { id, latest_invoice }: Subscription
): Promise<Invoice> {
  if (!latest_invoice) throw new Error(`Subscription ${id} has no invoice`);
  return stripe.invoices.retrieve(idOf(latest_invoice));
}

// ── A dispute ────────────────────────────────────────────────────────────

/** Its payment goes through, and its bank then disputes it as fraudulent. */
export const DISPUTED_CARD = 'pm_card_createDispute';

/** Ask Stripe until it has an answer; it works on a dispute in its own time. */
async function answerOf<T>(
  ask: () => Promise<T | undefined>,
  timeoutMessage: string,
  timeout = 60_000
): Promise<T> {
  const answers: T[] = [];
  await waitFor(
    async () => {
      const answer = await ask();
      if (answer !== undefined) answers.push(answer);
      return answers.length > 0;
    },
    { timeout, interval: 2_000, timeoutMessage }
  );
  return answers[0] as T;
}

/** The dispute Stripe opens on a payment by `DISPUTED_CARD`, a moment later. */
export const disputeOn = (
  stripe: StripeClient,
  chargeId: string
): Promise<Dispute> =>
  answerOf(
    async () => (await stripe.disputes.list({ charge: chargeId })).data[0],
    `Stripe opened no dispute on ${chargeId}`
  );

/**
 * Have the bank decide it: in test mode the evidence's own words do. A lost
 * one takes the payment and a fee off the platform's test balance, which the
 * live site's test transfers are paid from, so the same amount is paid back
 * in (in `cleanUp`).
 *
 * Refused unless the charge carries the tests' environment. A dispute has no
 * tag of its own, and production, which gets its events too, tells whose it is
 * by the charge's.
 */
export async function decideDispute(
  stripe: StripeClient,
  disputeId: string,
  outcome: 'won' | 'lost',
  cleanUp: CleanUp
): Promise<Dispute> {
  const { charge } = await stripe.disputes.retrieve(disputeId, {
    expand: ['charge'],
  });
  const env =
    typeof charge === 'string'
      ? undefined
      : charge.metadata[STRIPE_ENV_METADATA_KEY];
  if (env !== E2E_STRIPE_ENVIRONMENT) {
    throw new Error(
      `Dispute ${disputeId} is not decided: its charge is not tagged "${E2E_STRIPE_ENVIRONMENT}"`
    );
  }
  await stripe.disputes.update(disputeId, {
    evidence: {
      uncategorized_text:
        outcome === 'won' ? 'winning_evidence' : 'losing_evidence',
    },
    submit: true,
  });
  const dispute = await answerOf<Dispute>(async () => {
    const asked = await stripe.disputes.retrieve(disputeId);
    return asked.status === outcome ? asked : undefined;
  }, `Dispute ${disputeId} was not ${outcome}`);
  const taken = -dispute.balance_transactions.reduce(
    (sum, { net }) => sum + net,
    0
  );
  if (taken > 0) {
    cleanUp.later(() =>
      stripe.paymentIntents.create({
        amount: taken,
        currency: 'gbp',
        payment_method: 'pm_card_bypassPending',
        allowed_payment_method_types: ['card'],
        confirm: true,
        metadata: stripeEnvMetadata(E2E_STRIPE_ENVIRONMENT),
      })
    );
  }
  return dispute;
}
