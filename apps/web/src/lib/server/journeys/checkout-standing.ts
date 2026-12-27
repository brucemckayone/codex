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

/**
 * Begun beside the offer, for somebody signed in, so the till waits once and
 * not twice; answered once the offer is in. What it begins never rejects: an
 * offer that fails first leaves nothing behind.
 */
export function askStanding(
  api: Pick<ReturnType<typeof createServerApi>, 'access'>,
  courseId: string,
  signedIn: boolean
): (offer: Pick<CourseOffer, 'entitled'>) => Promise<CheckoutStanding> {
  const asked = signedIn ? readEntry(api, courseId) : null;
  return async (offer) => {
    if (offer.entitled) return { is: 'theirs' };
    if (!asked) return { is: 'open' };
    const entry = await asked;
    if (!entry) return { is: 'unread' };
    // Let in since the offer was read.
    if (entry.canEnter) return { is: 'theirs' };
    // The hold could not be looked up: they may have paid for it already.
    if (entry.disputeHold === undefined) return { is: 'unread' };
    return entry.disputeHold
      ? { is: 'held', hold: entry.disputeHold }
      : { is: 'open' };
  };
}

async function readEntry(
  api: Pick<ReturnType<typeof createServerApi>, 'access'>,
  courseId: string
) {
  try {
    return await api.access.courseEntry(courseId);
  } catch (err) {
    logReadFailure(
      'Portal checkout: the payment hold was not read',
      { courseId },
      err
    );
    return null;
  }
}
