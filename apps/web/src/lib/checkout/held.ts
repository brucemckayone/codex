/**
 * What somebody is told whose payment for a portal is being looked into: the
 * same words where the ways in would be and where a press is refused.
 */
import type { CourseDisputeHold } from '$lib/journeys/types';
import * as m from '$paraglide/messages';

export const heldLine = (hold: CourseDisputeHold): string =>
  hold === 'purchase_dispute'
    ? m.access_paused_dispute_purchase()
    : m.access_paused_dispute_subscription();
