/**
 * When a space says how much it holds. Under six pieces it does not: beside
 * what somebody is asked to join or to pay for, a small number says less than
 * none. The front page and the plans page ask here, today's and the drawn ones.
 */
const ENOUGH = 6;

export const enoughToCount = (pieces: number | null | undefined): boolean =>
  (pieces ?? 0) >= ENOUGH;
