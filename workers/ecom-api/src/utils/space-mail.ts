/**
 * The emails about somebody's plan or purchase, each naming the space it is of
 * (`organizationId`): that is what puts the space's name, logo and colours on
 * it. One with none goes out as the platform's.
 */

import type { ObservabilityClient } from '@codex/observability';
import type { LateWinRestore } from '@codex/purchase';
import type {
  SubscriptionService,
  WebhookEmailPayload,
} from '@codex/subscription';
import type { SendEmailToWorkerParams } from '@codex/worker-utils';
import type Stripe from 'stripe';

/** What an event's handling returns, a member's or a portal subscriber's. */
interface Handled {
  email?: WebhookEmailPayload;
  /** The member's space. */
  orgId?: string;
  /** The portal's; empty for a course of no space. */
  organizationId?: string;
}

/** The email an event's handling asks for, or undefined for none. */
export function mailOf(
  handled: Handled | undefined
): SendEmailToWorkerParams | undefined {
  if (!handled?.email) return undefined;
  const organizationId = handled.orgId || handled.organizationId || null;
  return { ...handled.email, organizationId };
}

/**
 * The space a subscription's payment was to, for the email about its refund.
 * Never rejects: the money is returned by now, and an email that cannot name
 * the space still goes.
 */
export async function spaceOfPayment(
  subscriptions: Pick<SubscriptionService, 'spaceOfPayment'>,
  charge: Stripe.Charge,
  obs: ObservabilityClient | undefined
): Promise<string | null> {
  const paid = charge.payment_intent;
  try {
    return await subscriptions.spaceOfPayment(
      charge.id,
      typeof paid === 'string' ? paid : (paid?.id ?? null)
    );
  } catch (error) {
    obs?.warn("A refund's space could not be read; its email goes as ours", {
      chargeId: charge.id,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

/** The `purchase-access-restored` email's send, from its facts and link. */
export function accessRestoredMail(facts: {
  to: string;
  name: string | null | undefined;
  userId: string;
  organizationId: string | null;
  email: NonNullable<LateWinRestore['email']>;
  itemUrl: string;
}): SendEmailToWorkerParams {
  const { email } = facts;
  return {
    to: facts.to,
    templateName: 'purchase-access-restored',
    category: 'transactional',
    userId: facts.userId,
    organizationId: facts.organizationId,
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
