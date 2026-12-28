/** What the refund email of a plan's payment says besides the amounts. */
import type { SubscriptionService } from '@codex/subscription';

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
export type SubscriptionRefundNote =
  | { duplicate: DuplicateSubscriptionRefund; superseded?: never }
  | { superseded: SupersededSubscriptionRefund; duplicate?: never };

/**
 * A second subscription the buyer already had was cancelled and refunded
 * (owner decision 2026-10-22): say so, and for another tier than the one that
 * stands, that Change plan switches to it.
 */
export function duplicateSubscriptionNote(
  duplicate: DuplicateSubscriptionRefund
): {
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
 * portal is gone, which is said as for a purchase, or its space was closing.
 */
export function supersededSubscriptionNote(
  superseded: SupersededSubscriptionRefund
): {
  contentTitle: string;
  accessNote: string;
} {
  if (superseded.kind === 'space_closing') {
    const { organizationName, planName } = superseded;
    return {
      contentTitle: `${planName} subscription`,
      accessNote: `${organizationName} is closing, so we've refunded you in full.`,
    };
  }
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
