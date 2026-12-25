/**
 * Whether somebody may be sold a portal, asked by its checkout as it opens and
 * again as they press: one question with one answer, so the page and the press
 * never disagree.
 *
 * `entitled` alone does not say it. It is false for somebody whose payment for
 * this portal is in dispute, and the workers refuse only a second payment of
 * the SAME kind: bought once and in dispute, its plan or a membership went
 * through. So whoever is signed in and may not enter is asked for the hold too.
 */
import type { CourseDisputeHold } from '$lib/journeys/types';
import type { CourseOffer } from '$lib/page-builder';
import type { createServerApi } from '../api';
import { logReadFailure } from '../read-failure';

export type CheckoutStanding =
  /** Nobody we know, or somebody without it: every way in is theirs to choose. */
  | { is: 'open' }
  /** They have it: led in, and asked to pay nothing. */
  | { is: 'theirs' }
  /** Paid for, and that payment is being looked into: no way in is sold. */
  | { is: 'held'; hold: CourseDisputeHold }
  /** No answer. Never taken for a no: nothing is sold on it. */
  | { is: 'unread' };

export async function standingAtCheckout(
  api: Pick<ReturnType<typeof createServerApi>, 'access'>,
  offer: Pick<CourseOffer, 'entitled'>,
  courseId: string,
  signedIn: boolean
): Promise<CheckoutStanding> {
  if (offer.entitled) return { is: 'theirs' };
  if (!signedIn) return { is: 'open' };
  try {
    const entry = await api.access.courseEntry(courseId);
    // Let in since the offer was read.
    if (entry.canEnter) return { is: 'theirs' };
    return entry.disputeHold
      ? { is: 'held', hold: entry.disputeHold }
      : { is: 'open' };
  } catch (err) {
    logReadFailure(
      'Portal checkout: the payment hold was not read',
      { courseId },
      err
    );
    return { is: 'unread' };
  }
}
