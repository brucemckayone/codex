/**
 * Payment Webhook Handlers
 *
 * Processes Stripe payment lifecycle events:
 * - charge.refunded → record each refund; a full refund ends access, a
 *   partial one keeps it (P-1); email each refund once
 * - refund.updated, refund.failed → record the refund's status; claw back a
 *   refund that was pending at charge.refunded; a failed one is support's
 * - charge.dispute.* → record the dispute; a chargeback pauses access and
 *   claws back paid slices, won pays them back, lost refunds the purchase
 *   (Codex-sxu5a, Codex-2hxff.9), and a win after the loss undoes it
 *   (Codex-2hxff.70). `processDispute` is shared with the hourly
 *   reconcile, which settles disputes whose events were missed
 *   (./dispute-reconcile.ts, Codex-2hxff.58)
 *
 * Cache invalidation uses the shared `invalidateForUser` helper from
 * `@codex/subscription` so a refund/dispute bumps COLLECTION_USER_LIBRARY
 * for the affected user (their newly-revoked content must disappear from the
 * library view on the next fetch). One-time purchases are content-scoped,
 * not org-scoped, so COLLECTION_USER_SUBSCRIPTION is not touched here.
 * See docs/payments/access.md ("Keeping caches in step", "Streaming revocation").
 *
 * Security:
 * - Signature already verified by verifyStripeSignature middleware
 * - Idempotent: processRefund / processDispute check state before mutating
 */

import { AccessRevocation, type RevocationReason } from '@codex/access';
import { VersionedCache } from '@codex/cache';
import {
  DISPUTE_CHARGEBACK_OPEN_STATUSES,
  DISPUTE_CLOSED_STATUSES,
  disputeAppealOf,
  isForeignStripeEnvironment,
  STRIPE_EVENTS,
  settlesAsLost,
} from '@codex/constants';
import type { ObservabilityClient } from '@codex/observability';
import {
  LateWinRefundRefusedError,
  type LateWinRefundStep,
  type LateWinRestore,
  type PurchaseService,
  STANDING_REFUND_STATUSES,
  supportRequesterOf,
} from '@codex/purchase';
import { ServiceUnavailableError } from '@codex/service-errors';
import type { Bindings } from '@codex/shared-types';
import {
  type CourseSubscriptionService,
  invalidateForUser,
  type SubscriptionService,
} from '@codex/subscription';
import {
  createWebhookServices,
  type SendEmailToWorkerParams,
  sendEmailToWorker,
} from '@codex/worker-utils';
import type { Context } from 'hono';
import type Stripe from 'stripe';
import type { StripeWebhookEnv } from '../types';
import {
  describeRootCause,
  isTransientError,
} from '../utils/error-classification';
import { purchaseItemUrl, webAppOrigin } from '../utils/item-link';

/** The reasons a refund or a dispute writes into the streaming block. */
type PaymentBlockReason = Extract<
  RevocationReason,
  'refund' | 'purchase_dispute' | 'subscription_dispute'
>;

/**
 * What a refund or dispute does outside the database: the buyer's library
 * cache and the per-org streaming block. Every effect is fire-and-forget and a
 * no-op without `CACHE_KV` (dev stub / misconfigured env), so a KV hiccup never
 * surfaces as a 500. Built from the webhook's context (`accessEffectsFor`), or
 * by the hourly dispute reconcile from the scheduled handler's bindings
 * (Codex-2hxff.58).
 */
export interface AccessEffects {
  /**
   * Bump the user's library collection version, so the next library fetch
   * omits the newly-revoked content. A no-op without a userId.
   */
  invalidateLibrary(userId: string | undefined): void;
  /**
   * Write the per-user, per-org KV revocation key. Only for an event that
   * reduces access AND names both: one-time purchase refunds return
   * `{ userId }` only and deliberately skip it (the library bump is enough,
   * because `processRefund` soft-deletes `contentAccess`). Mirror of
   * `revokeAccess` in `subscription-webhook.ts`.
   *
   * `reason` is what the content page shows while the key lives: an opened
   * chargeback pauses access (`'purchase_dispute'`, `'subscription_dispute'`,
   * Codex-2hxff.60); a refund or a lost dispute ends it (`'refund'`).
   */
  revokeAccess(userId: string, orgId: string, reason: PaymentBlockReason): void;
  /**
   * Clear that key once a won dispute has restored the access the chargeback
   * paused (Codex-2hxff.9). The stream endpoint still checks access before
   * signing, so over-clearing never grants anything; it only lets the
   * restored access stream again before the key's TTL. Mirror of
   * `clearAccess` in `subscription-webhook.ts`.
   */
  clearRevocation(userId: string, orgId: string): void;
}

export function createAccessEffects(deps: {
  kv: Bindings['CACHE_KV'];
  waitUntil: (promise: Promise<unknown>) => void;
  obs: ObservabilityClient | undefined;
}): AccessEffects {
  const { kv, waitUntil, obs } = deps;

  /**
   * Errors are swallowed inside the promise, and around `waitUntil` too, and
   * logged at `level`.
   */
  function inBackground(
    run: () => Promise<unknown>,
    failure: string,
    fields: Record<string, unknown>,
    level: 'warn' | 'error'
  ): void {
    const log = (message: string, error: unknown) =>
      obs?.[level](message, {
        ...fields,
        error: error instanceof Error ? error.message : String(error),
      });
    try {
      waitUntil(run().catch((error: unknown) => log(failure, error)));
    } catch (error) {
      log(`${failure}: waitUntil threw synchronously`, error);
    }
  }

  return {
    invalidateLibrary(userId) {
      if (!userId || !kv) return;
      // `waitUntil` goes into the CONFIG, not only to `invalidateForUser`
      // below. The helper's copy sinks the invalidation; only the instance's
      // own copy can sink a data-slot put from `get`/`getWithResult`. Nothing
      // reads through this cache today, which is exactly how Codex-03uh3
      // stayed invisible next door.
      const cache = new VersionedCache({ kv, waitUntil, obs });
      try {
        invalidateForUser(
          cache,
          waitUntil,
          { userId, reason: 'refund' },
          obs ? { logger: obs } : undefined
        );
      } catch (error) {
        obs?.warn('payment-webhook: invalidateForUser threw synchronously', {
          userId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    },
    // A failed revoke is a warning: the database mark still refuses the
    // stream, and `disputeHold` rebuilds the same reason from it.
    revokeAccess(userId, orgId, reason) {
      if (!kv) return;
      const revocation = new AccessRevocation(kv, obs);
      inBackground(
        () => revocation.revoke(userId, orgId, reason),
        'payment-webhook: AccessRevocation.revoke failed',
        { userId, orgId, reason },
        'warn'
      );
    },
    // A failed clear is an error: the key keeps refusing a buyer whose
    // dispute was won, for up to its TTL, while the library and the database
    // say it is settled.
    clearRevocation(userId, orgId) {
      if (!kv) return;
      const revocation = new AccessRevocation(kv, obs);
      inBackground(
        () => revocation.clear(userId, orgId),
        'payment-webhook: AccessRevocation.clear failed',
        { userId, orgId },
        'error'
      );
    },
  };
}

/** The webhook's effects: its bindings, and its request's `waitUntil`. */
function accessEffectsFor(c: Context<StripeWebhookEnv>): AccessEffects {
  return createAccessEffects({
    kv: c.env.CACHE_KV,
    // Read when an effect runs, as before: one without CACHE_KV never does.
    waitUntil: (promise) => c.executionCtx.waitUntil(promise),
    obs: c.get('obs'),
  });
}

/** A refunded purchase, as `processRefund` returns it. */
interface RefundedPurchase {
  accessEnded: boolean;
  duplicatePayment?: boolean;
  itemTitle?: string | null;
  /**
   * This refund is the late win's of a first payment (Codex-2hxff.70, Q1):
   * the buyer keeps the item through the purchase they made since.
   */
  lateWinKeptThrough?: { purchasedAt: string } | null;
  /**
   * A blocked sale's refund (Codex-z1t3c): its buyer could no longer open
   * the item when the payment landed, so it is refunded in full.
   */
  itemUnavailable?: boolean;
  /** The charge is refunded in full by the refunds standing now. */
  refundedInFull?: boolean;
  /** A blocked sale refunded in part, the rest still owed and to come. */
  restOwed?: boolean;
}

type RefundCancellation = NonNullable<
  Awaited<ReturnType<SubscriptionService['cancelForFullRefund']>>
>;
/** A duplicate subscription's refund, as `cancelForFullRefund` describes it. */
type DuplicateSubscriptionRefund = NonNullable<RefundCancellation['duplicate']>;
/** An ended old subscription's refund beside the one that stands, likewise. */
type SupersededSubscriptionRefund = NonNullable<
  RefundCancellation['superseded']
>;

/**
 * A subscription charge's refund that ends nothing of the buyer's, and what
 * its email says instead (Codex-2hxff.15).
 */
type SubscriptionRefundNote =
  | { duplicate: DuplicateSubscriptionRefund; superseded?: never }
  | { superseded: SupersededSubscriptionRefund; duplicate?: never };

/**
 * Email the payer about each refund of the charge not yet emailed, once per
 * refund, with that refund's amount (owner decision 2026-10-19, "One per
 * refund"). `claimRefundEmails` marks them first, so a redelivery sends
 * nothing. For a purchase, the email says whether the buyer keeps access
 * (P-1); a subscription charge's says neither, unless it paid for a second
 * subscription the buyer already had, or for an old one ended beside the one
 * that stands (Codex-2hxff.15).
 */
async function sendRefundEmails(
  c: Context<StripeWebhookEnv>,
  service: PurchaseService,
  charge: Stripe.Charge,
  purchase: RefundedPurchase | undefined,
  subscriptionNote?: SubscriptionRefundNote
): Promise<void> {
  const to = charge.billing_details?.email || charge.receipt_email;
  if (!to) return;

  const claimed = await service.claimRefundEmails(charge.id);
  const { contentTitle, accessNote } = subscriptionNote?.duplicate
    ? duplicateSubscriptionNote(subscriptionNote.duplicate)
    : subscriptionNote?.superseded
      ? supersededSubscriptionNote(subscriptionNote.superseded)
      : purchaseNote(charge, purchase);
  for (const refund of claimed) {
    sendEmailToWorker(c.env, c.executionCtx, {
      to,
      templateName: 'refund-processed',
      category: 'transactional',
      data: {
        userName: charge.billing_details?.name || 'there',
        contentTitle,
        refundAmount: `£${(refund.amountCents / 100).toFixed(2)}`,
        originalAmount: `£${(charge.amount / 100).toFixed(2)}`,
        refundDate: new Date().toLocaleDateString('en-GB'),
        accessNote,
      },
    });
  }
}

function purchaseNote(
  charge: Stripe.Charge,
  purchase: RefundedPurchase | undefined
): { contentTitle: string; accessNote: string } {
  // The purchase's own title: a charge carries none of ours.
  const contentTitle =
    purchase?.itemTitle || charge.metadata?.contentTitle || 'Content';
  return {
    contentTitle,
    accessNote: purchase ? purchaseAccessNote(purchase, contentTitle) : '',
  };
}

/**
 * What a purchase's refund email says about the buyer's access.
 *
 * - A second payment for an item the buyer owned was refunded automatically
 *   (Codex-2hxff.14): say why, and that the first purchase stands. First, so
 *   a late-won duplicate's refund reads it too: it refunds the second
 *   payment, never the first. Only while the buyer still holds the item: a
 *   late-won duplicate whose original was refunded since is refunded too
 *   (owner, "Refund it"), and its buyer holds nothing, so its access has
 *   ended.
 * - A late win refunds the FIRST payment of a buyer who bought it again
 *   (Codex-2hxff.70, Q1): the purchase they made since stands.
 *
 * Before both: a payment that landed when its buyer could no longer open the
 * item (deleted, team-only, its organisation deleted, detached) was blocked
 * and is refunded in full (Codex-z1t3c; owner 2026-11-15 and D54): the item
 * is gone, so it says that, never "you still have it". Its words come from
 * the purchase's fresh total (`processRefund`), never the event's snapshot,
 * so an event retried after the rest landed still says "in full":
 * - "in full" once the refunds standing now cover the charge
 *   (`refundedInFull`);
 * - "the rest will follow" only while the rest is owed and still to come
 *   (`restOwed`: the row is `pending`, so its own refund or the hourly
 *   owed-refund sweep makes it);
 * - otherwise a part refund that promises nothing (the row is refunded
 *   already, and a refund after that is support's).
 */
function purchaseAccessNote(
  purchase: RefundedPurchase,
  contentTitle: string
): string {
  if (purchase.itemUnavailable) {
    if (purchase.refundedInFull) {
      return `${contentTitle} is no longer available, so we've refunded you in full.`;
    }
    return purchase.restOwed
      ? `${contentTitle} is no longer available, so we're refunding your payment in full. The rest will follow.`
      : `${contentTitle} is no longer available. This refunds part of your payment.`;
  }
  if (purchase.duplicatePayment && !purchase.accessEnded) {
    return `You still have ${contentTitle}. This refunds a second payment for it.`;
  }
  if (purchase.lateWinKeptThrough) {
    return `You still have ${contentTitle} through your purchase on ${londonShortDate(purchase.lateWinKeptThrough.purchasedAt)}. This refunds your first payment for it.`;
  }
  return purchase.accessEnded
    ? `Your access to ${contentTitle} has ended.`
    : `You keep access to ${contentTitle}.`;
}

const SHORT_MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(
  ' '
);

/**
 * A London calendar date as the late-win note draws it, "22 Nov 2026".
 * en-GB's own short month writes September "Sept".
 */
function londonShortDate(iso: string): string {
  const part = new Map(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    })
      .formatToParts(new Date(iso))
      .map(({ type, value }) => [type, value])
  );
  return `${part.get('day')} ${SHORT_MONTHS[Number(part.get('month')) - 1]} ${part.get('year')}`;
}

/**
 * A second subscription the buyer already had was cancelled and refunded
 * (owner decision 2026-10-22): say so, and for another tier than the one that
 * stands, that Change plan switches to it.
 */
function duplicateSubscriptionNote(duplicate: DuplicateSubscriptionRefund): {
  contentTitle: string;
  accessNote: string;
} {
  const settled = 'We cancelled the second subscription and refunded it.';
  if (duplicate.kind === 'course') {
    return {
      contentTitle: `${duplicate.courseTitle} subscription`,
      accessNote: `You were already subscribed to ${duplicate.courseTitle}. ${settled}`,
    };
  }
  const switchTo = duplicate.otherTier
    ? ` You can switch to ${duplicate.tierName} with Change plan.`
    : '';
  return {
    contentTitle: `${duplicate.tierName} subscription to ${duplicate.organizationName}`,
    accessNote: `You were already subscribed to ${duplicate.organizationName}. ${settled}${switchTo}`,
  };
}

/**
 * An old subscription, revived next to the newer one that stands, was ended and
 * its payment refunded (owner decision 7): the buyer still subscribes. Or its
 * portal is gone, which is said as for a purchase.
 */
function supersededSubscriptionNote(superseded: SupersededSubscriptionRefund): {
  contentTitle: string;
  accessNote: string;
} {
  const refunds =
    'This refunds a payment on your old subscription, which has ended.';
  if (superseded.kind === 'course') {
    const { courseTitle, gone } = superseded;
    return {
      contentTitle: `${courseTitle} subscription`,
      accessNote: gone
        ? `${courseTitle} is no longer available, so we've refunded you in full.`
        : `You still subscribe to ${courseTitle}. ${refunds}`,
    };
  }
  return {
    contentTitle: `${superseded.tierName} subscription to ${superseded.organizationName}`,
    accessNote: `You still subscribe to ${superseded.organizationName}. ${refunds}`,
  };
}

function extractPaymentIntentId(
  ref: string | Stripe.PaymentIntent | null | undefined
): string | undefined {
  if (!ref) return undefined;
  return typeof ref === 'string' ? ref : ref.id;
}

/**
 * A Stripe `created` (seconds) as a Date. A charge's is the payment time: a
 * purchase rebuilt by a refund that beat its checkout is dated by it
 * (Codex-2hxff.68), so its organisation slice goes to the owner at the sale.
 */
function stripeTime(seconds: number | undefined): Date | undefined {
  return seconds !== undefined && Number.isFinite(seconds)
    ? new Date(seconds * 1000)
    : undefined;
}

async function handleChargeRefunded(
  event: Stripe.Event,
  service: PurchaseService,
  subscriptionService: SubscriptionService,
  courseSubscriptionService: CourseSubscriptionService,
  c: Context<StripeWebhookEnv>
): Promise<void> {
  const obs = c.get('obs');
  const charge = event.data.object as Stripe.Charge;
  const paymentIntentId = extractPaymentIntentId(charge.payment_intent);

  // Every refund of the charge, recorded first (owner decision 2026-10-19,
  // "One refunds table"). The event names none: charge.refunds is no longer
  // sent (API 2022-11-15).
  const listed = await service.recordChargeRefunds({
    id: charge.id,
    paymentIntentId: paymentIntentId ?? null,
  });
  // What the purchase counts as refunded NOW, from that fresh list, never the
  // event's snapshot `amount_refunded`: a late or retried event must not
  // re-apply a refund that failed and was settled since (MED-2). Newest
  // first. The subscription's full-refund cancel below still reads Stripe's
  // snapshot, safely: a late or retried event can only cancel what its own
  // on-time delivery, with the same snapshot, would have cancelled, and a
  // settlement never un-cancels a subscription (owner, 2026-10-24).
  const standing = listed.filter((refund) =>
    (STANDING_REFUND_STATUSES as readonly string[]).includes(
      refund.status ?? ''
    )
  );
  const refundedCents = standing.reduce(
    (sum, refund) => sum + refund.amount,
    0
  );
  const [latestRefund] = standing;

  // The charge's amount is every source's clawback denominator (D1); each
  // refund's share is read from Stripe (Codex-2hxff.8).
  const clawbackCharge = { id: charge.id, amountCents: charge.amount };

  // Subscription-invoice clawback (Codex-13v21): reverse the creator/org
  // transfers made at invoice.payment_succeeded for this charge. Keyed by
  // charge.id + sourceType='subscription', so it no-ops for one-time-purchase
  // charges (those are handled by processRefund below) — calling both never
  // double-reverses. Runs regardless of payment_intent presence because
  // subscription payouts are keyed by charge, not payment_intent.
  await subscriptionService.reverseSubscriptionPayoutsForCharge(clawbackCharge);

  if (!paymentIntentId) {
    obs?.warn('Refund event missing payment_intent', { chargeId: charge.id });
    return;
  }

  // A partial refund keeps access (P-1): processRefund decides from the
  // charge's cumulative amount refunded.
  const refundResult = await service.processRefund(paymentIntentId, {
    charge: clawbackCharge,
    stripeRefundId: latestRefund?.id,
    refundAmountCents: refundedCents,
    refundReason: latestRefund?.reason ?? undefined,
    paidAt: stripeTime(charge.created),
  });
  obs?.info('Charge refund processed', {
    chargeId: charge.id,
    paymentIntentId,
    amountRefunded: refundedCents,
    stripeRefundId: latestRefund?.id,
    accessEnded: refundResult?.accessEnded ?? null,
  });

  // Library cache bump is always safe once we have a userId. A purchase's
  // access ends through its entitlement; the streaming block is written for
  // a cancelled subscription below.
  accessEffectsFor(c).invalidateLibrary(refundResult?.userId);

  // After the clawback and the purchase, so a Stripe failure here never holds
  // those up, and before the emails, so a refund that ends nothing of the
  // buyer's says why it was made (Codex-2hxff.15). A transient failure is
  // rethrown before any email: the redelivery sends the one email, worded
  // right. A permanent one still lets the generic email go, then is rethrown.
  // A redelivery repeats only steps that are safe to repeat.
  let subscriptionNote: SubscriptionRefundNote | undefined;
  let endFailure: unknown;
  try {
    subscriptionNote = await endSubscriptionForFullRefund(
      c,
      subscriptionService,
      courseSubscriptionService,
      {
        chargeId: charge.id,
        paymentIntentId,
        amountCents: charge.amount,
        amountRefundedCents: charge.amount_refunded,
      }
    );
  } catch (error) {
    if (isTransientError(error)) throw error;
    endFailure = error;
  }

  await sendRefundEmails(c, service, charge, refundResult, subscriptionNote);
  if (endFailure) throw endFailure;
}

/**
 * A full refund of the current period's subscription payment cancels the
 * subscription and ends access now (owner decision P-4; a partial refund, or
 * one of another payment, leaves it running). It is cancelled at Stripe, then
 * ended here as `customer.subscription.deleted` would end it, cancellation
 * email included: this is its first end, so that event finds it already ended
 * when it lands and sends nothing (Codex-2hxff.15).
 *
 * A tier subscription's streaming block is written too, from the deletion's
 * own result: only when this was the user's current subscription for the
 * org, so an old one ending never blocks the one they still pay for. A
 * course plan's grant is revoked instead, as on deletion: the org-wide block
 * would also stop the subscriber's purchases and tier content (owner
 * decision 2026-10-20).
 *
 * A refund of a second subscription the user already had, or of an old one
 * ended beside the one that stands (owner decision 7), ends nothing of
 * theirs (Codex-2hxff.15): no block, no ending. What its email says is
 * returned.
 *
 * A failure is alerted with what support needs, then rethrown: a transient one
 * makes Stripe redeliver, and a permanent one would otherwise end as a quiet
 * 200 while the customer, refunded in full, goes on being billed.
 */
async function endSubscriptionForFullRefund(
  c: Context<StripeWebhookEnv>,
  subscriptionService: SubscriptionService,
  courseSubscriptionService: CourseSubscriptionService,
  charge: Parameters<SubscriptionService['cancelForFullRefund']>[0]
): Promise<SubscriptionRefundNote | undefined> {
  try {
    const ended = await subscriptionService.cancelForFullRefund(charge);
    if (!ended) return undefined;
    if (ended.duplicate) return { duplicate: ended.duplicate };
    if (ended.superseded) return { superseded: ended.superseded };
    const { subscription, cancelled } = ended;
    if (subscription.kind === 'course') {
      await courseSubscriptionService.handleCourseSubscriptionDeleted(
        cancelled
      );
      accessEffectsFor(c).invalidateLibrary(subscription.userId);
      return undefined;
    }
    const webAppUrl = c.env.WEB_APP_URL;
    if (!webAppUrl) {
      // The cancellation email's links are built from it: without it they
      // point nowhere, or the email is refused.
      c.get('obs')?.error(
        'WEB_APP_URL is not set: the cancellation email after a full refund has no working links',
        { errorId: crypto.randomUUID(), chargeId: charge.chargeId }
      );
    }
    const deleted = await subscriptionService.handleSubscriptionDeleted(
      cancelled,
      webAppUrl || ''
    );
    const effects = accessEffectsFor(c);
    effects.invalidateLibrary(subscription.userId);
    if (deleted?.userId && deleted.orgId) {
      effects.revokeAccess(deleted.userId, deleted.orgId, 'refund');
    }
    if (deleted?.email) {
      sendEmailToWorker(c.env, c.executionCtx, deleted.email);
    }
    return undefined;
  } catch (error) {
    c.get('obs')?.error(
      "A subscription payment was refunded in full but the subscription could not be ended: check it at Stripe and the subscriber's access by hand",
      {
        errorId: crypto.randomUUID(),
        chargeId: charge.chargeId,
        paymentIntentId: charge.paymentIntentId,
        error: error instanceof Error ? error.message : String(error),
      }
    );
    throw error;
  }
}

/**
 * A refund's status changed (`refund.updated`, `refund.failed`). Each change is
 * recorded in `refunds`. A refund is emailed once, usually at
 * `charge.refunded`; one not emailed by then is emailed once it succeeds.
 *
 * - `succeeded`: a refund still pending when `charge.refunded` arrived is
 *   clawed back now (owner decision Q1, 2026-10-19).
 * - `failed`, possibly after it succeeded: Stripe returns the money, but the
 *   customer must still be refunded some other way, so the clawback stands
 *   (one that failed straight from pending is clawed back now). The row is
 *   support's to settle: they refund the customer elsewhere or re-pay the
 *   creators (owner decision 2026-10-19, "Hold it for support"). A purchase
 *   it refunded in part no longer counts it as refunded (2026-10-24).
 * - `canceled`: nothing was paid out and nothing is clawed back. A purchase
 *   it refunded in part no longer counts it, as for `failed` (2026-10-25).
 */
async function handleRefundUpdated(
  event: Stripe.Event,
  stripe: Stripe,
  service: PurchaseService,
  subscriptionService: SubscriptionService,
  c: Context<StripeWebhookEnv>
): Promise<void> {
  const obs = c.get('obs');
  const refund = event.data.object as Stripe.Refund;
  const chargeId =
    typeof refund.charge === 'string' ? refund.charge : refund.charge?.id;
  if (!chargeId) {
    obs?.warn('Refund event names no charge', { refundId: refund.id });
    return;
  }

  // A refund carries no codex_env tag; its charge does. Production and local
  // development share one Stripe sandbox (Codex-2hxff.5).
  const charge = await stripe.charges.retrieve(chargeId);
  const environment = c.env.ENVIRONMENT || 'development';
  if (isForeignStripeEnvironment(charge.metadata, environment)) {
    obs?.info(`${event.type} ignored: another environment's charge`, {
      refundId: refund.id,
      chargeId,
      objectEnvironment: charge.metadata?.codex_env,
      environment,
    });
    return;
  }
  const paymentIntentId = extractPaymentIntentId(charge.payment_intent);
  // A blocked payment's failed refund whose chargeback carries what is still
  // owed is the support charge page's, not Failed refunds' (owner D66, review
  // r7). Read before the record, so a failure here is redelivered and still
  // alerts (the record's change is what alerts).
  const carriedBy =
    refund.status === 'failed'
      ? await service.chargebackCarryingRefund({
          stripeRefundId: refund.id,
          chargeId: charge.id,
        })
      : null;

  // First, so support sees a failure while a clawback step is still retrying.
  const changed = await service.recordRefund({
    stripeRefundId: refund.id,
    stripeChargeId: charge.id,
    paymentIntentId: paymentIntentId ?? null,
    amountCents: refund.amount,
    currency: refund.currency,
    status: refund.status,
    reason: refund.reason ?? null,
    failureReason: refund.failure_reason ?? null,
    stripeCreatedAt: new Date(refund.created * 1000),
    // A support refund names its requester (Codex-2hxff.28); one made in the
    // Stripe Dashboard has none.
    requestedByUserId: supportRequesterOf(refund),
  });

  if (refund.status === 'canceled') {
    if (changed) {
      // charge.refunded handled it when it was created, as for any refund.
      obs?.error(
        "A refund was canceled after charge.refunded handled it; check the buyer's access by hand",
        { errorId: crypto.randomUUID(), refundId: refund.id, chargeId }
      );
    }
    // It returned nothing, as a failed one (owner decision 2026-10-25): a
    // purchase it refunded in part counts only the refunds that still stand.
    if (paymentIntentId)
      await service.restateStandingRefunds(paymentIntentId, charge.id);
    return;
  }
  if (refund.status === 'failed' && changed && carriedBy) {
    obs?.error(
      "A blocked payment's refund failed at Stripe, and its chargeback carries what is still owed: settle it on the support charge page (Paid another way), not in Failed refunds, which doesn't list it",
      {
        errorId: crypto.randomUUID(),
        refundId: refund.id,
        chargeId,
        disputeId: carriedBy,
        amountCents: refund.amount,
        failureReason: refund.failure_reason ?? null,
      }
    );
  } else if (refund.status === 'failed' && changed) {
    obs?.error(
      "A refund failed at Stripe: support must refund the customer another way, or re-pay the creators. A subscription whose current period's payment it refunded in full has already been cancelled",
      {
        errorId: crypto.randomUUID(),
        refundId: refund.id,
        chargeId,
        amountCents: refund.amount,
        failureReason: refund.failure_reason ?? null,
      }
    );
  }
  if (refund.status !== 'succeeded' && refund.status !== 'failed') return;

  const clawbackCharge = { id: charge.id, amountCents: charge.amount };
  await subscriptionService.reverseSubscriptionPayoutsForCharge(clawbackCharge);
  const purchase = paymentIntentId
    ? // An already-refunded purchase runs only its clawback.
      await service.processRefund(paymentIntentId, {
        charge: clawbackCharge,
        stripeRefundId: refund.id,
        refundAmountCents: charge.amount_refunded,
        refundReason: refund.reason ?? undefined,
        paidAt: stripeTime(charge.created),
      })
    : undefined;
  if (refund.status === 'failed' && paymentIntentId) {
    // It returned nothing (owner decision 2026-10-24): a purchase it refunded
    // in part counts only the refunds that still stand. After processRefund,
    // which may raise the amount from the charge's.
    await service.restateStandingRefunds(paymentIntentId, charge.id);
  }
  // Usually emailed at charge.refunded already; one that was waiting on the
  // customer then is emailed now. A failed refund is never emailed.
  if (refund.status === 'succeeded') {
    await sendRefundEmails(c, service, charge, purchase);
  }
}

/** What a dispute's handling acts through (Codex-2hxff.58). */
export interface DisputeDeps {
  stripe: Stripe;
  purchase: PurchaseService;
  subscription: SubscriptionService;
  /** The worker's `ENVIRONMENT`: another environment's dispute is ignored. */
  environment: string;
  obs: ObservabilityClient | undefined;
  effects: AccessEffects;
  /**
   * Sends one email through notifications-api, fire-and-forget: the late
   * win's access-restored email (Codex-2hxff.70). The webhook's goes
   * through its request, the reconcile's through the scheduled handler.
   */
  mail: (params: SendEmailToWorkerParams) => void;
  /**
   * `WEB_APP_URL`, the web app's origin an email's links are built on
   * (`webAppOrigin`); unset or not a URL only when misconfigured.
   */
  webAppUrl: string | undefined;
}

/** What `processDispute` did with a dispute. */
export type DisputeOutcome =
  /** It names no charge, or the charge is another environment's. */
  | 'ignored'
  /** Recorded only: its outcome was applied already, or Stripe added its status since. */
  | 'recorded'
  /** Recorded, then acted on. */
  | 'acted';

/**
 * A dispute's status changed (`charge.dispute.created`, `.updated`, `.closed`,
 * `.funds_withdrawn`, `.funds_reinstated`; Codex-2hxff.9, design in
 * docs/payments/dispute-record.md). The webhook passes the event's dispute;
 * the hourly reconcile passes one whose events were missed (Codex-2hxff.58).
 */
async function handleDispute(
  event: Stripe.Event,
  stripe: Stripe,
  service: PurchaseService,
  subscriptionService: SubscriptionService,
  c: Context<StripeWebhookEnv>
): Promise<void> {
  await processDispute(
    event.data.object as Stripe.Dispute,
    {
      stripe,
      purchase: service,
      subscription: subscriptionService,
      environment: c.env.ENVIRONMENT || 'development',
      obs: c.get('obs'),
      effects: accessEffectsFor(c),
      mail: (params) => sendEmailToWorker(c.env, c.executionCtx, params),
      webAppUrl: c.env.WEB_APP_URL,
    },
    event.type
  );
}

/**
 * Record a dispute, forward only, then act on the status the record now has,
 * not the one passed in: Stripe does not deliver events in order. Owner
 * decisions P-2 and Q1–Q3.
 *
 * - **Inquiry** (`warning_*`): no money taken. The open record holds the
 *   sale's unpaid payouts; the buyer keeps access.
 * - **Chargeback open**: the purchase is marked disputed and its access
 *   paused; paid slices are reversed by the dispute's share, unpaid ones held.
 * - **Won**: access restored; what was reversed is paid back by new pending
 *   payouts; held slices released. Won after it was lost (`lateWonAt`), the
 *   loss is undone (`undoLateWin`, Codex-2hxff.70).
 * - **Lost**: the purchase becomes refunded; reversals stand; held slices are
 *   cancelled (`cancelled_by_dispute`).
 * - **Closed inquiry** (`warning_closed`, and `prevented`, which Stripe
 *   defines as a dispute "prevented from becoming a formal chargeback"):
 *   nothing to undo; the held slices are released. A `prevented` dispute that
 *   has a reversal step anyway is alerted (Codex-2hxff.59).
 *
 * A subscription invoice's dispute moves the same money (the clawback acts on
 * both sources), and acts on its subscription (docs/payments/
 * subscription-disputes.md): a chargeback pauses its access, then its billing;
 * a win restores both; a loss ends its access, then cancels it at Stripe.
 * Each Stripe call that changes the subscription comes after the clawback, so
 * a Stripe failure cannot stop the money moving. (Finding the subscription can
 * ask Stripe first, but only for a charge with no payout rows: nothing to
 * claw back.)
 *
 * **An appeal** of a lost chargeback (`appeal_*`; owner D34) is recorded,
 * and acted on, as lost, with the appeal marked on the row (the record does
 * this: `recordDispute`). So a loss never applied is applied through an
 * appeal, and a late win undoes it as any late win. Stripe does not deliver
 * events in order, so an appeal is recorded at the dispute's live status
 * (`liveDispute`), never the event's. A `lost` for a row whose appeal ran may
 * be an event older than the appeal: the record asks (`appealCheck`), and
 * the live status is recorded instead.
 *
 * `trigger` names the caller in the log: the event type, or the reconcile.
 * `receivedLive` says the dispute was just read from Stripe (the reconcile's
 * is), so it is not read again.
 */
export async function processDispute(
  received: Stripe.Dispute,
  deps: DisputeDeps,
  trigger: string,
  { receivedLive = false }: { receivedLive?: boolean } = {}
): Promise<DisputeOutcome> {
  const { stripe, purchase, subscription, environment, obs, effects } = deps;
  const chargeId =
    typeof received.charge === 'string' ? received.charge : received.charge?.id;
  if (!chargeId) {
    obs?.warn('Dispute event names no charge', { disputeId: received.id });
    return 'ignored';
  }

  // A dispute carries no codex_env tag; its charge does. Production and local
  // development share one Stripe sandbox (Codex-2hxff.5).
  const charge = await stripe.charges.retrieve(chargeId);
  if (isForeignStripeEnvironment(charge.metadata, environment)) {
    obs?.info(`${trigger} ignored: another environment's charge`, {
      disputeId: received.id,
      chargeId,
      objectEnvironment: charge.metadata?.codex_env,
      environment,
    });
    return 'ignored';
  }
  const paymentIntentId =
    extractPaymentIntentId(charge.payment_intent) ??
    extractPaymentIntentId(received.payment_intent);
  const record = (read: Stripe.Dispute, live: boolean) =>
    purchase.recordDispute({
      stripeDisputeId: read.id,
      stripeChargeId: charge.id,
      paymentIntentId: paymentIntentId ?? null,
      amountCents: read.amount,
      currency: read.currency,
      status: read.status,
      live,
      reason: read.reason ?? null,
      stripeCreatedAt: new Date(read.created * 1000),
    });

  // An appeal's event is read live: Stripe does not deliver in order.
  const appealEvent =
    !receivedLive && disputeAppealOf(received.status) !== null;
  let dispute = appealEvent ? await liveDispute(stripe, received.id) : received;
  let live = receivedLive || appealEvent;
  let recorded = await record(dispute, live);
  // A `lost` event for a row whose appeal ran: the decision, or an event
  // older than the appeal. Stripe says which. Never asked of a live status.
  if (recorded?.appealCheck) {
    dispute = await liveDispute(stripe, dispute.id);
    live = true;
    recorded = await record(dispute, live);
  }
  // The record refused a won dispute's move to lost, which Stripe documents
  // no way to make (Codex-2hxff.70, design §3.3). A late win's `lost` event
  // arriving after its `won` one is the usual cause, and no fault: only a
  // dispute Stripe says is lost NOW is alerted. Nothing changes either way.
  if (recorded?.refusedLost) {
    await alertIfWonReportedLost(stripe, obs, dispute, live);
  }
  // An applied outcome stops here: a late win settled by hand under release
  // step R18 included, so nothing is restored, re-paid, refunded or sent.
  if (!recorded || recorded.outcomeAppliedAt) return 'recorded';

  const status = recorded.status;
  const disputeInput = {
    stripeDisputeId: dispute.id,
    chargeId: charge.id,
    paymentIntentId: paymentIntentId ?? null,
  };
  const clawbackCharge = { id: charge.id, amountCents: charge.amount };
  const clawBack = async () => {
    await subscription.reverseSubscriptionPayoutsForCharge(clawbackCharge);
    if (paymentIntentId) {
      await purchase.clawBackPurchaseCharge(paymentIntentId, clawbackCharge);
    }
  };
  // Every step is idempotent, so a redelivery or the reconcile can run it again.
  const openChargeback = async () => {
    if (paymentIntentId) {
      // Org-scoped purchases revoke access within their org; orgless
      // creator-direct purchases (`purchases.organizationId` nullable,
      // Codex-69t7c) have no org, so the guard below skips org-scoped
      // revocation. The reason says access is paused, not ended, so the
      // content page shows the dispute notice (Codex-2hxff.60).
      const paused = await purchase.processDispute(paymentIntentId, {
        stripeDisputeId: dispute.id,
        disputeReason: dispute.reason ?? undefined,
      });
      effects.invalidateLibrary(paused?.userId);
      // Not when the buyer keeps the item through another purchase (a dispute
      // of a duplicate payment): the block would stop every stream in the
      // org, including the copy they own (Codex-2hxff.14).
      if (paused?.userId && paused.orgId && paused.accessEnded) {
        effects.revokeAccess(paused.userId, paused.orgId, 'purchase_dispute');
      }
    }
    const pausedSubscription = await subscription.pauseForDispute(disputeInput);
    blockSubscriber(effects, pausedSubscription, 'subscription_dispute');
    await clawBack();
    if (pausedSubscription) {
      await subscription.pauseBillingForDispute(pausedSubscription, dispute.id);
    }
  };

  if (isOneOf(status, DISPUTE_CHARGEBACK_OPEN_STATUSES)) {
    try {
      await openChargeback();
    } catch (error) {
      // Nothing marks an open chargeback done, so this is the signal: the
      // buyer may still have access, the subscription may still bill them,
      // and paid slices may not be reversed. A transient failure is
      // redelivered by Stripe, and the hourly reconcile re-runs an open
      // chargeback while its events are in its window (Codex-2hxff.58).
      obs?.error(
        'A chargeback was recorded but opening it failed: access may not be paused, billing may not be paused, or paid slices may not be clawed back. It is retried; if this repeats, check them by hand',
        {
          errorId: crypto.randomUUID(),
          disputeId: dispute.id,
          chargeId,
          purchaseId: recorded.purchaseId,
          subscriptionId: recorded.subscriptionId,
          courseSubscriptionId: recorded.courseSubscriptionId,
          error: error instanceof Error ? error.message : String(error),
        }
      );
      throw error;
    }
    obs?.info('Chargeback opened: access paused, paid slices clawed back', {
      disputeId: dispute.id,
      chargeId,
      status,
      amountCents: recorded.amountCents,
    });
    return 'acted';
  }

  if (status === 'won') {
    // Lost, then decided for us after all (Codex-2hxff.70): the loss is undone.
    if (recorded.lateWonAt) {
      return await undoLateWin(dispute, charge, recorded, deps, disputeInput);
    }
    if (paymentIntentId) {
      const restored = await purchase.restoreDisputedPurchase(paymentIntentId);
      effects.invalidateLibrary(restored?.userId);
      if (restored?.userId && restored.orgId) {
        effects.clearRevocation(restored.userId, restored.orgId);
      }
    }
    // Before the outcome is marked: a Stripe failure here is redelivered.
    await restoreSubscriptionAfterWin(subscription, effects, disputeInput);
    await purchase.settleWonDispute(dispute.id);
    obs?.info('Dispute won: access restored, the clawback paid back', {
      disputeId: dispute.id,
      chargeId,
    });
    return 'acted';
  }

  if (status === 'lost') {
    if (paymentIntentId) {
      // The dispute is re-checked inside the loss (FOR SHARE): one a late
      // win overtook is no longer lost, and nothing is refunded (§4.8).
      const ended = await purchase.processLostDispute(
        paymentIntentId,
        recorded.amountCents,
        dispute.id,
        { chargeId: charge.id }
      );
      effects.invalidateLibrary(ended?.userId);
      // Written when it opened, unless it opened already lost: again here.
      // Not when the buyer keeps the item through another purchase.
      if (ended?.userId && ended.orgId && ended.accessEnded) {
        effects.revokeAccess(ended.userId, ended.orgId, 'refund');
      }
    }
    // A subscription's access ends now; it is cancelled at Stripe after the
    // clawback, so the cancel cannot keep the held slices from being cut.
    // `customer.subscription.deleted` then overwrites the reason with
    // `'subscription_deleted'`: the later reason wins.
    const endedSubscription = await subscription.pauseForDispute(disputeInput);
    blockSubscriber(effects, endedSubscription, 'refund');
    // The clawback now cancels or reduces the held slices like a refund.
    await clawBack();
    if (endedSubscription) {
      await subscription.cancelForLostDispute(disputeInput);
    }
    // Marked as lost only: a late win recorded since this run read the row
    // is the undo's to mark (§4.8), and marked here it would never run.
    const marked = await purchase.markDisputeOutcomeApplied(dispute.id, {
      status: 'lost',
    });
    if (marked === 'moved') {
      obs?.warn(
        'Dispute lost run found it no longer lost (a late win overtook it): its outcome is left for the late win to mark',
        {
          disputeId: dispute.id,
          chargeId,
          purchaseId: recorded.purchaseId,
          subscriptionId: recorded.subscriptionId,
          courseSubscriptionId: recorded.courseSubscriptionId,
        }
      );
      return 'acted';
    }
    obs?.info('Dispute lost: purchase refunded, held slices cancelled', {
      disputeId: dispute.id,
      chargeId,
    });
    return 'acted';
  }

  // An inquiry, open or closed: no money moved. Its record holds or releases
  // the sale's unpaid payouts.
  if (isOneOf(status, DISPUTE_CLOSED_STATUSES)) {
    if (status === 'prevented') {
      await alertPreventedAfterClawback(purchase, obs, {
        disputeId: dispute.id,
        chargeId,
        purchaseId: recorded.purchaseId,
        subscriptionId: recorded.subscriptionId,
        courseSubscriptionId: recorded.courseSubscriptionId,
      });
    }
    await purchase.markDisputeOutcomeApplied(dispute.id, { status });
  }
  obs?.info('Dispute inquiry recorded', {
    disputeId: dispute.id,
    chargeId,
    status,
  });
  return 'acted';
}

/** A dispute row as `recordDispute` hands it back. */
type RecordedDispute = NonNullable<
  Awaited<ReturnType<PurchaseService['recordDispute']>>
>;

/**
 * A chargeback won after it was lost (Codex-2hxff.70; late-win data design
 * §4), undone in the won path's order: the buyer, then the subscription,
 * then the money, then the outcome. Every step is idempotent, and each
 * Stripe call that can fail comes before the outcome is marked, so a failure
 * is retried with nothing marked: by Stripe's redelivery, then hourly by the
 * reconcile, which retries every won row not yet applied.
 *
 * 1. The buyer of a purchase or a course gets it back, unless they bought it
 *    again, it was a duplicate payment, refunds still cover it, or another
 *    dispute holds it (`restoreAfterLateWin`).
 * 2. A subscription is restored as a normal win restores it; one the loss
 *    cancelled stays ended, and its subscriber is not emailed (Q2).
 * 3. Every step the dispute wrote is re-paid, the loss's own included. The
 *    re-pay rows are held until the outcome is marked.
 * 4. A payment the buyer made twice is refunded: the first payment of a
 *    buyer who bought it again (Q1), or a duplicate payment (owner, "Refund
 *    it"). After the re-pay, so the refund comes off the held re-pay rows.
 *    One Stripe has pending waits, unmarked, for its settling.
 * 5. The outcome is marked, then logged at info (Q6: ids and counts only).
 * 6. A buyer whose access came back is told, once (Q5). The email, with its
 *    link, is made ready BEFORE the mark: once the mark commits, nothing
 *    comes back for it (a redelivery and the hourly run stop at the record),
 *    so from the mark to the send only the email's claim is awaited.
 */
async function undoLateWin(
  dispute: Stripe.Dispute,
  charge: Stripe.Charge,
  recorded: RecordedDispute,
  deps: DisputeDeps,
  disputeInput: Parameters<SubscriptionService['restoreAfterDispute']>[0]
): Promise<DisputeOutcome> {
  const { purchase, subscription, obs, effects } = deps;

  const restored = await purchase.restoreAfterLateWin(dispute.id);
  effects.invalidateLibrary(restored?.userId);
  if (restored?.outcome === 'restored' && restored.orgId) {
    effects.clearRevocation(restored.userId, restored.orgId);
  }
  await restoreSubscriptionAfterWin(subscription, effects, disputeInput);
  const repaid = await purchase.repayWonDispute(dispute.id);

  // A blocked sale (Codex-z1t3c) granted nothing, as a duplicate did: the
  // late win refunds it if the loss did (`refundedByTheLoss`).
  const refund: LateWinRefundStep =
    restored?.outcome === 'rebought' ||
    restored?.outcome === 'duplicate' ||
    restored?.outcome === 'unavailable'
      ? await refundFirstPayment(deps, dispute.id, charge, recorded.purchaseId)
      : 'none';
  if (refund === 'pending') {
    // Waiting is not a fault (§11): only the hourly reconcile's next run ends
    // it. The refund's own `refund.updated` cannot: its clawback waits for
    // this win to settle, so it is retried until the outcome is marked.
    obs?.info(
      'Late win: its refund is pending at Stripe; the outcome is marked once it settles',
      { disputeId: dispute.id, purchaseId: recorded.purchaseId }
    );
    return 'acted';
  }

  // Its link is read here, not between the mark and the claim: a request
  // cancelled during the read then leaves the whole undo to be retried,
  // where after the mark it would lose the email for good.
  const notice =
    restored?.outcome === 'restored'
      ? await accessRestoredNotice(deps, charge, restored)
      : null;

  await purchase.markDisputeOutcomeApplied(dispute.id, { status: 'won' });
  obs?.info('Late win: loss undone', {
    disputeId: dispute.id,
    chargeId: charge.id,
    purchaseId: recorded.purchaseId,
    subscriptionId: recorded.subscriptionId,
    courseSubscriptionId: recorded.courseSubscriptionId,
    outcome: restored?.outcome ?? null,
    repaid: repaid.repaid,
    cancelled: repaid.cancelled,
    debtsClosed: repaid.debtsClosed,
    refund,
  });

  if (notice) await tellBuyerAccessIsBack(deps, dispute.id, notice);
  return 'acted';
}

/**
 * A won dispute's subscription restored as the chargeback paused it: its
 * library caches cleared and its streaming block lifted, unless another
 * chargeback still holds it.
 */
async function restoreSubscriptionAfterWin(
  subscription: SubscriptionService,
  effects: AccessEffects,
  disputeInput: Parameters<SubscriptionService['restoreAfterDispute']>[0]
): Promise<void> {
  const restored = await subscription.restoreAfterDispute(disputeInput);
  if (!restored?.restored) return;
  const { userId, organizationId } = restored.subscription;
  effects.invalidateLibrary(userId);
  if (organizationId) effects.clearRevocation(userId, organizationId);
}

/**
 * The late win's refund of a payment the buyer made twice: the first payment
 * of a buyer who bought the item again (Q1; design §4.5), or a duplicate
 * payment (owner, "Refund it"). A refund Stripe did not make is alerted at
 * error on every try (`alertLateWinRefundNotMade`), then rethrown: nothing is
 * marked, so its re-pay rows stay held and the reconcile tries it again. Any
 * other error is rethrown without that alert.
 */
async function refundFirstPayment(
  deps: DisputeDeps,
  disputeId: string,
  charge: Stripe.Charge,
  purchaseId: string | null
): Promise<LateWinRefundStep> {
  try {
    return await deps.purchase.refundFirstPaymentAfterLateWin(
      disputeId,
      { id: charge.id, amountCents: charge.amount },
      deps.environment
    );
  } catch (error) {
    if (error instanceof LateWinRefundRefusedError) {
      alertLateWinRefundNotMade(deps.obs, { disputeId, purchaseId }, error);
    }
    throw error;
  }
}

/**
 * The late win's refund Stripe did not make, alerted at error (owner
 * decision 2026-10-23, "Retry hourly, alert") with what Stripe answered: its
 * code, type and HTTP status, each null when Stripe gave none, never its
 * message (owner, 2026-11-08). It reads as refused only when the error is
 * (`refused`, the rule its own message reads too); anything else (an
 * outage, a rate limit, a key without the right) as could not be refunded.
 */
function alertLateWinRefundNotMade(
  obs: ObservabilityClient | undefined,
  ids: { disputeId: string; purchaseId: string | null },
  error: LateWinRefundRefusedError
): void {
  const answered = {
    stripeCode: error.context?.stripeCode ?? null,
    stripeType: error.context?.stripeType ?? null,
    stripeStatusCode: error.context?.stripeStatusCode ?? null,
  };
  obs?.error(
    error.refused
      ? 'Late win: Stripe refused the refund of a payment the buyer made twice (bought again, or a duplicate). Nothing is marked; it is retried hourly'
      : 'Late win: a payment the buyer made twice (bought again, or a duplicate) could not be refunded. Nothing is marked; it is retried hourly',
    { errorId: crypto.randomUUID(), ...ids, ...answered }
  );
}

/**
 * The late win's access-restored email for its buyer, made ready before the
 * outcome is marked (`accessRestoredNotice`): ready to send, or why not.
 */
type AccessRestoredNotice = { userId: string } & (
  | { mail: SendEmailToWorkerParams }
  | { notSent: 'no_title' | 'no_address' | 'no_web_app' }
);

/**
 * The access-restored email (Q5; design §7), in the refund email's shape:
 * its address and name are the charge's billing ones. Its button opens the
 * item's own page, or the buyer's library when it has none
 * (`purchaseItemUrl`, Codex-0u7kb). That link is the one read here, and only
 * for an email that would go: one with a title, an address and a
 * `WEB_APP_URL` that is a URL. It never rejects, so it never stops the undo.
 */
async function accessRestoredNotice(
  deps: DisputeDeps,
  charge: Stripe.Charge,
  restored: LateWinRestore
): Promise<AccessRestoredNotice> {
  const { userId, email } = restored;
  if (!email) return { userId, notSent: 'no_title' };
  const to = charge.billing_details?.email || charge.receipt_email;
  if (!to) return { userId, notSent: 'no_address' };
  const webApp = webAppOrigin(deps.webAppUrl);
  if (!webApp) return { userId, notSent: 'no_web_app' };
  const itemUrl = await purchaseItemUrl(
    deps.purchase,
    restored.purchaseId,
    webApp,
    deps.obs
  );
  return {
    userId,
    mail: accessRestoredMail({
      to,
      name: charge.billing_details?.name,
      userId,
      email,
      itemUrl,
    }),
  };
}

/** The `purchase-access-restored` email's send, from its facts and link. */
function accessRestoredMail(facts: {
  to: string;
  name: string | null | undefined;
  userId: string;
  email: NonNullable<LateWinRestore['email']>;
  itemUrl: string;
}): SendEmailToWorkerParams {
  const { email } = facts;
  return {
    to: facts.to,
    templateName: 'purchase-access-restored',
    category: 'transactional',
    userId: facts.userId,
    data: {
      userName: facts.name || 'there',
      contentTitle: email.contentTitle,
      accessSentence: email.isCourse
        ? 'so the course is open to you again.'
        : "so it's back in your library and ready to watch.",
      amount: `£${(email.amountCents / 100).toFixed(2)}`,
      paidOn: new Date(email.paidAt).toLocaleDateString('en-GB', {
        timeZone: 'Europe/London',
      }),
      itemUrl: facts.itemUrl,
      buttonLabel: email.isCourse ? 'Go to the course' : 'Watch now',
    },
  };
}

/**
 * The buyer whose access came back is told, once (Q5; design §7). Claimed on
 * `buyer_told_at` first, so a redelivery or the hourly retry never sends a
 * second; sent after the outcome is marked, so it never runs ahead of the
 * undo. Nothing is awaited between the claim and handing the email to the
 * mailer, whose `waitUntil` keeps it past the response: a request cancelled
 * in that gap would spend the claim with nothing sent. One that cannot be
 * sent is not retried: the outcome is marked. Nothing comes back for one
 * dropped here either, so each drop is logged with ids, never the address.
 */
async function tellBuyerAccessIsBack(
  deps: DisputeDeps,
  disputeId: string,
  notice: AccessRestoredNotice
): Promise<void> {
  const { obs } = deps;
  if ('notSent' in notice) {
    logAccessRestoredNotSent(obs, disputeId, notice.userId, notice.notSent);
    return;
  }
  try {
    if (!(await deps.purchase.claimLateWinBuyerEmail(disputeId))) return;
  } catch (error) {
    // Rethrowing cannot help: a redelivery or the hourly run stops at the
    // outcome marked above, so the buyer is never told.
    obs?.error(
      "Late win: the buyer's access-restored email could not be claimed, so it was not sent, and it is not retried",
      {
        errorId: crypto.randomUUID(),
        disputeId,
        userId: notice.userId,
        error: error instanceof Error ? error.message : String(error),
        // The service's wrap says only "An unexpected error occurred".
        cause: describeRootCause(error),
      }
    );
    return;
  }
  deps.mail(notice.mail);
}

/**
 * An access-restored email that is not sent, logged once the outcome is
 * marked: no title or no address at warn, a `WEB_APP_URL` that is unset or
 * not a URL at error, since every such email is lost until it is set.
 */
function logAccessRestoredNotSent(
  obs: ObservabilityClient | undefined,
  disputeId: string,
  userId: string,
  reason: Extract<AccessRestoredNotice, { notSent: unknown }>['notSent']
): void {
  switch (reason) {
    case 'no_title':
      obs?.warn(
        "Late win: the buyer's access-restored email was not sent: the item's title could not be read",
        { errorId: crypto.randomUUID(), disputeId, userId }
      );
      return;
    case 'no_address':
      obs?.warn(
        "Late win: the buyer's access-restored email was not sent: the charge has no email address",
        { errorId: crypto.randomUUID(), disputeId, userId }
      );
      return;
    case 'no_web_app':
      obs?.error(
        "WEB_APP_URL is unset or not a URL: the late win's access-restored email has no working link, so it was not sent",
        { errorId: crypto.randomUUID(), disputeId }
      );
      return;
  }
}

/**
 * The dispute as Stripe has it now, for an appeal's events (owner D34).
 * Stripe does not deliver events in order, so an `appeal_needs_response` can
 * arrive after the `appeal_under_review`, after the bank's decision, or an
 * old `lost` after the appeal began: recording the live status, never the
 * event's, keeps a stale one from writing anything wrong. A transient read
 * failure is a 503, so Stripe redelivers the event. A permanent one (a 404,
 * say) is left as it is: the classifier acknowledges it, and the hourly
 * reconcile re-reads the dispute.
 */
async function liveDispute(
  stripe: Stripe,
  disputeId: string
): Promise<Stripe.Dispute> {
  try {
    return await stripe.disputes.retrieve(disputeId);
  } catch (error) {
    if (!isTransientError(error)) throw error;
    throw new ServiceUnavailableError(
      'An appealed dispute could not be read from Stripe; it is retried',
      { disputeId },
      { cause: error }
    );
  }
}

/**
 * A won dispute's record refused a `lost` (design §11, "Won reported lost").
 * Stripe is read at most once, and not at all when the dispute held is live
 * already (an appeal's, a re-read, or the reconcile's). A late `lost` event
 * that the win overtook is no fault, so only a dispute Stripe now says is
 * lost, or under an appeal, which only a loss reaches, is alerted, ids only.
 */
async function alertIfWonReportedLost(
  stripe: Stripe,
  obs: ObservabilityClient | undefined,
  held: Stripe.Dispute,
  heldIsLive: boolean
): Promise<void> {
  const now = heldIsLive ? held : await stripe.disputes.retrieve(held.id);
  if (!settlesAsLost(now.status)) return;
  obs?.error(
    'A won dispute was reported lost: nothing changed, check it in Stripe',
    { errorId: crypto.randomUUID(), disputeId: held.id }
  );
}

/**
 * A `prevented` dispute never became a chargeback, so nothing should have
 * been clawed back for it, and nothing is paid back (Codex-2hxff.59 item 5).
 * Stripe's own definition rules it out. A reversal step means the chargeback
 * handling ran too, so its money stays with the platform, and the buyer's
 * access and the subscription's billing may still be paused, until a person
 * settles them.
 */
async function alertPreventedAfterClawback(
  purchase: PurchaseService,
  obs: ObservabilityClient | undefined,
  ids: {
    disputeId: string;
    chargeId: string;
    purchaseId: string | null;
    subscriptionId: string | null;
    courseSubscriptionId: string | null;
  }
): Promise<void> {
  const steps = await purchase.countDisputeReversalSteps(ids.disputeId);
  if (steps === 0) return;
  obs?.error(
    "A dispute ended 'prevented' after money was clawed back for it: its reversals stand and nothing pays them back, and the buyer's access and the subscription's billing may still be paused. Re-pay the creators and restore access and billing by hand",
    { errorId: crypto.randomUUID(), ...ids, reversalSteps: steps }
  );
}

/**
 * A subscription a dispute paused or ended: its library caches cleared, and
 * the streaming block written for its organisation, with `reason`
 * (`'subscription_dispute'` while paused, `'refund'` once lost).
 */
function blockSubscriber(
  effects: AccessEffects,
  subscription: { userId: string; organizationId: string | null } | undefined,
  reason: PaymentBlockReason
): void {
  if (!subscription) return;
  effects.invalidateLibrary(subscription.userId);
  if (subscription.organizationId) {
    effects.revokeAccess(
      subscription.userId,
      subscription.organizationId,
      reason
    );
  }
}

function isOneOf<Status extends string>(
  status: string,
  statuses: readonly Status[]
): status is Status {
  return (statuses as readonly string[]).includes(status);
}

export async function handlePaymentWebhook(
  event: Stripe.Event,
  stripe: Stripe,
  c: Context<StripeWebhookEnv>
) {
  const obs = c.get('obs');

  // The registry's services, as routes get them (Codex-2hxff.54).
  const { services, release } = await createWebhookServices(
    c.env,
    c.executionCtx,
    { obs, stripe }
  );

  try {
    const service = services.purchase;
    const subscriptionService = services.subscription;

    switch (event.type) {
      case STRIPE_EVENTS.CHARGE_REFUNDED:
        await handleChargeRefunded(
          event,
          service,
          subscriptionService,
          services.courseSubscription,
          c
        );
        break;

      case STRIPE_EVENTS.REFUND_UPDATED:
      case STRIPE_EVENTS.REFUND_FAILED:
        await handleRefundUpdated(
          event,
          stripe,
          service,
          subscriptionService,
          c
        );
        break;

      case STRIPE_EVENTS.CHARGE_DISPUTE_CREATED:
      case STRIPE_EVENTS.CHARGE_DISPUTE_UPDATED:
      case STRIPE_EVENTS.CHARGE_DISPUTE_CLOSED:
      case STRIPE_EVENTS.CHARGE_DISPUTE_FUNDS_WITHDRAWN:
      case STRIPE_EVENTS.CHARGE_DISPUTE_FUNDS_REINSTATED:
        await handleDispute(event, stripe, service, subscriptionService, c);
        break;

      default:
        obs?.info('Unhandled payment webhook event', { type: event.type });
    }
  } finally {
    release();
  }
}
