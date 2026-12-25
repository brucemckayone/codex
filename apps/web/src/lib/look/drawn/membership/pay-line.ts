/**
 * The line "how it is paid", for a member: what it is about, and whether it is
 * there at all. The page's bar and the line itself ask the same. Pure.
 */
import type { MemberPlan, PlanOption } from '$lib/membership/plan';

/**
 * With one plan here, and theirs, the only change there is: the other way to
 * pay. Null where there are several to choose from.
 */
export function otherWay(options: readonly PlanOption[]): PlanOption | null {
  const [one, two, more] = options;
  if (!one || !two || more) return null;
  return one.mine ? two : one;
}

/**
 * Nothing to say of it: the one change would be the year, and a payment is
 * due. The card is put right first, and only then the year (as `footOf`).
 */
export const waitsForTheCard = (
  plan: Pick<MemberPlan, 'standing'>,
  options: readonly PlanOption[]
): boolean => plan.standing === 'due' && otherWay(options)?.interval === 'year';
