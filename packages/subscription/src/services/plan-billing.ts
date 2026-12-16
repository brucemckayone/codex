/**
 * Your membership's Stripe reads (Codex-4mxee.10.7, home-you MERGE.md U1/U2):
 * the card each of the viewer's plans at one organisation pays with, and
 * those plans' invoices as one list, newest first.
 *
 * Pure over Stripe: the caller (SubscriptionService) resolves the plans from
 * our own rows, scoped to the viewer AND the organisation, so nothing here
 * can reach a subscription the viewer does not hold. Never cached: money
 * reads are fresh (BUILD-E10E, Money and Stripe).
 *
 * ## Why a card per plan
 *
 * A Checkout session in subscription mode saves the card it collected on the
 * SUBSCRIPTION (`default_payment_method`), and that overrides the customer's
 * `invoice_settings.default_payment_method` for its invoices (Stripe:
 * payments/checkout/subscriptions/update-payment-details). The membership and
 * every course plan were each bought through their own Checkout, so each can
 * pay with a different card. The billing portal's card update sets only the
 * customer's default (customer-management/portal-deep-links), so a plan that
 * carries its own card keeps charging it after Change card. Each plan's card
 * is therefore read from its own subscription, falling back to the
 * customer's default only when the subscription has none.
 */

import { InternalServiceError, ValidationError } from '@codex/service-errors';
import type {
  PlanCard,
  PlanInvoice,
  PlanInvoicePage,
  PlanPaymentMethod,
  WaitingPlanBilling,
} from '@codex/shared-types';
import type Stripe from 'stripe';
import { readWaitingBilling } from './billing-change';

/** One of the viewer's plans at an organisation, as our rows hold it. */
export interface BillingPlanRef {
  kind: 'membership' | 'course';
  /** Our row id: `subscriptions.id` or `course_subscriptions.id`. */
  id: string;
  /** The tier's name, or the course's title. */
  planName: string;
  status: string;
  stripeSubscriptionId: string;
  stripeCustomerId: string;
}

// ─── Cards ───────────────────────────────────────────────────────────────────

function cardOf(
  method: Stripe.PaymentMethod | null | undefined
): PlanCard | null {
  if (!method || method.type !== 'card' || !method.card) return null;
  return {
    brand: method.card.brand,
    last4: method.card.last4,
    expMonth: method.card.exp_month,
    expYear: method.card.exp_year,
  };
}

/** An expanded field that may still arrive as a bare id. */
async function paymentMethodOf(
  stripe: Stripe,
  field: string | Stripe.PaymentMethod | null | undefined
): Promise<Stripe.PaymentMethod | null> {
  if (!field) return null;
  return typeof field === 'string'
    ? stripe.paymentMethods.retrieve(field)
    : field;
}

/** The open invoice's next retry, from the subscription's latest invoice. */
function nextAttemptOf(
  latest: string | Stripe.Invoice | null | undefined
): string | null {
  if (!latest || typeof latest === 'string') return null;
  if (latest.status !== 'open' || !latest.next_payment_attempt) return null;
  return new Date(latest.next_payment_attempt * 1000).toISOString();
}

/**
 * A change of billing waiting for the renewal, from the subscription's
 * record (billing-change.ts), dated by the item's period end. A record whose
 * billing the item already has has landed: nothing waits.
 */
function waitingBillingOf(sub: Stripe.Subscription): WaitingPlanBilling | null {
  const waiting = readWaitingBilling(sub.metadata);
  const item = sub.items?.data?.[0];
  if (!waiting || !item) return null;
  if (item.price?.recurring?.interval === waiting.interval) return null;
  return {
    interval: waiting.interval,
    amountCents: waiting.amountCents,
    effectiveAt: new Date(item.current_period_end * 1000).toISOString(),
  };
}

/**
 * The card each plan pays with (see the file's docblock), and the open
 * invoice's next retry. One subscription read per plan, and one customer
 * read per customer only when a plan has no card of its own. A Stripe
 * failure fails the read: the page then says it could not show the card,
 * never a wrong one.
 */
export async function readPlanPaymentMethods(
  stripe: Stripe,
  plans: readonly BillingPlanRef[]
): Promise<PlanPaymentMethod[]> {
  const live = await Promise.all(
    plans.map((plan) =>
      stripe.subscriptions.retrieve(plan.stripeSubscriptionId, {
        expand: ['default_payment_method', 'latest_invoice'],
      })
    )
  );

  const own = await Promise.all(
    live.map((sub) => paymentMethodOf(stripe, sub.default_payment_method))
  );

  // The customer's default, read once per customer, only where it is needed.
  const customerDefaults = new Map<string, Promise<PlanCard | null>>();
  const customerCard = (customerId: string) => {
    let pending = customerDefaults.get(customerId);
    if (!pending) {
      pending = stripe.customers
        .retrieve(customerId, {
          expand: ['invoice_settings.default_payment_method'],
        })
        .then(async (customer) => {
          if (customer.deleted) return null;
          return cardOf(
            await paymentMethodOf(
              stripe,
              customer.invoice_settings?.default_payment_method
            )
          );
        });
      customerDefaults.set(customerId, pending);
    }
    return pending;
  };

  return Promise.all(
    plans.map(async (plan, index) => {
      const sub = live[index];
      if (!sub) {
        throw new InternalServiceError('A plan subscription was not read', {
          planId: plan.id,
        });
      }
      // Stripe's order: the subscription's payment method, then its legacy
      // source, then the customer's default. A plan with its own that is
      // not a card (a bank debit, a legacy source) pays with that, so it is
      // never shown the customer's card.
      const ownMethod = own[index];
      const hasOwn = ownMethod !== null || Boolean(sub.default_source);
      const card = hasOwn
        ? cardOf(ownMethod)
        : await customerCard(plan.stripeCustomerId);
      return {
        kind: plan.kind,
        id: plan.id,
        planName: plan.planName,
        status: plan.status,
        card,
        cardSource: hasOwn ? 'plan' : card ? 'customer' : null,
        nextAttempt: nextAttemptOf(sub.latest_invoice),
        waitingBilling: waitingBillingOf(sub),
      };
    })
  );
}

// ─── Invoices ────────────────────────────────────────────────────────────────

const CURSOR = /^(\d{1,12})_(in_[A-Za-z0-9]{1,128})$/;

/** The position after which the next page starts: created, then id. */
interface InvoiceCursor {
  created: number;
  id: string;
}

/** The schema checks the shape first; this is the parse, refusing as it does. */
export function parseInvoiceCursor(cursor: string): InvoiceCursor {
  const match = CURSOR.exec(cursor);
  if (!match?.[1] || !match[2]) {
    throw new ValidationError('That is not a page of receipts.', { cursor });
  }
  return { created: Number(match[1]), id: match[2] };
}

function cursorOf(invoice: Pick<Stripe.Invoice, 'created' | 'id'>): string {
  return `${invoice.created}_${invoice.id}`;
}

/** Newest first; one second's invoices by id, so the order is total. */
function newerFirst(
  a: Pick<Stripe.Invoice, 'created' | 'id'>,
  b: Pick<Stripe.Invoice, 'created' | 'id'>
): number {
  if (a.created !== b.created) return b.created - a.created;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

/** Strictly after the cursor in the list's order. */
function after(
  invoice: Pick<Stripe.Invoice, 'created' | 'id'>,
  cursor: InvoiceCursor | null
): boolean {
  if (!cursor) return true;
  return newerFirst({ created: cursor.created, id: cursor.id }, invoice) < 0;
}

/**
 * What the receipts list shows: what was paid (a £0 one moved no money: a
 * switch the credit covered), and what is due now. Drafts, voided and
 * uncollectible invoices are not receipts.
 */
function shown(invoice: Stripe.Invoice): boolean {
  if (invoice.status === 'paid') return invoice.amount_paid > 0;
  return invoice.status === 'open';
}

function toPlanInvoice(
  invoice: Stripe.Invoice,
  plan: BillingPlanRef
): PlanInvoice {
  const paid = invoice.status === 'paid';
  const paidAt = invoice.status_transitions?.paid_at;
  return {
    id: invoice.id,
    kind: plan.kind,
    planId: plan.id,
    planName: plan.planName,
    status: paid ? 'paid' : 'open',
    amountCents: paid ? invoice.amount_paid : invoice.amount_due,
    currency: invoice.currency,
    createdAt: new Date(invoice.created * 1000).toISOString(),
    paidAt: paid && paidAt ? new Date(paidAt * 1000).toISOString() : null,
    receiptUrl: invoice.hosted_invoice_url ?? null,
  };
}

interface InvoiceStream {
  plan: BillingPlanRef;
  buffer: Stripe.Invoice[];
  more: boolean;
  startingAfter: string | undefined;
}

/**
 * One page of the plans' invoices, newest first, as one list. Stripe lists
 * invoices per subscription, so each plan is a stream merged by date: each
 * stream is read again only when its shown invoices run out, which keeps the
 * order right however many a stream filters out. The cursor is the last
 * invoice's `created` and id: the next page asks each stream for invoices
 * made up to that second and keeps those after it.
 */
export async function listPlanInvoices(
  stripe: Stripe,
  plans: readonly BillingPlanRef[],
  options: { limit: number; cursor?: string }
): Promise<PlanInvoicePage> {
  const cursor = options.cursor ? parseInvoiceCursor(options.cursor) : null;
  const perRead = Math.min(100, options.limit + 1);
  const streams: InvoiceStream[] = plans.map((plan) => ({
    plan,
    buffer: [],
    more: true,
    startingAfter: undefined,
  }));

  const fill = async (stream: InvoiceStream): Promise<void> => {
    while (stream.buffer.length === 0 && stream.more) {
      const page = await stripe.invoices.list({
        subscription: stream.plan.stripeSubscriptionId,
        limit: perRead,
        ...(cursor && { created: { lte: cursor.created } }),
        ...(stream.startingAfter && { starting_after: stream.startingAfter }),
      });
      const last = page.data[page.data.length - 1];
      stream.more = page.has_more && last !== undefined;
      stream.startingAfter = last?.id;
      stream.buffer = page.data
        .filter((invoice) => shown(invoice) && after(invoice, cursor))
        .sort(newerFirst);
    }
  };

  const taken: { invoice: Stripe.Invoice; plan: BillingPlanRef }[] = [];
  while (taken.length < options.limit) {
    await Promise.all(streams.map(fill));
    let next: InvoiceStream | null = null;
    for (const stream of streams) {
      const head = stream.buffer[0];
      if (!head) continue;
      const best = next?.buffer[0];
      if (!best || newerFirst(head, best) < 0) next = stream;
    }
    const invoice = next?.buffer.shift();
    if (!next || !invoice) break;
    taken.push({ invoice, plan: next.plan });
  }

  await Promise.all(streams.map(fill));
  const more = streams.some((stream) => stream.buffer.length > 0);
  const last = taken[taken.length - 1];
  return {
    items: taken.map(({ invoice, plan }) => toPlanInvoice(invoice, plan)),
    nextCursor: more && last ? cursorOf(last.invoice) : null,
  };
}
