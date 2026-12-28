/**
 * What is paid back of a plan that ends before its paid period does: for each
 * payment, the share of it that bought days nobody can use any more.
 *
 * - By the day. One that has begun counts as unused, and part of a penny as a
 *   whole one: both in the member's favour, and never more than was paid.
 * - Each payment on its own. A move up mid-period was paid apart, for the days
 *   from the move to the period's end.
 * - Counted from the time Stripe says the plan ended, never from now: a try
 *   made again then asks for the same amount.
 */

const DAY_SECONDS = 24 * 60 * 60;

/** A line of an invoice: what it cost, and the days it bought. In seconds. */
export interface BoughtDays {
  amountCents: number;
  start: number;
  end: number;
}

export interface PaidBill {
  lines: readonly BoughtDays[];
  /** What the card paid of it. Credit may have paid the rest. */
  paidCents: number;
  /** What was given back of that payment before. */
  refundedCents: number;
}

export interface Unused {
  cents: number;
  /** The days left, for the letter; 0 when the bill bought none of them. */
  days: number;
}

export function unusedOf(bill: PaidBill, endedAt: number): Unused {
  let worth = 0;
  let unused = 0;
  let days = 0;
  for (const { amountCents, start, end } of bill.lines) {
    worth += amountCents;
    const total = Math.round((end - start) / DAY_SECONDS);
    if (end <= endedAt || total <= 0) continue;
    const left = Math.min(total, Math.ceil((end - endedAt) / DAY_SECONDS));
    unused += (amountCents * left) / total;
    days = Math.max(days, left);
  }
  if (worth <= 0 || unused <= 0) return { cents: 0, days };
  // The card's part of the bill, where a discount or credit made it less.
  // Rounded to a millionth first: 18 / 31 of a sum is never quite exact.
  const share = Math.min(1, unused / worth);
  const back = Math.ceil(Number((bill.paidCents * share).toFixed(6)));
  const standing = Math.max(0, bill.paidCents - bill.refundedCents);
  return { cents: Math.min(back, standing), days };
}
