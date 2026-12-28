/**
 * What a member of a closing space reads about their money: on their
 * membership page while their plan is still on the list, and in the letter once
 * it has ended. One place for both, so that they can't say different things.
 *
 * It never says only "nothing is paid back". Where a bank decides something may
 * be, where credit paid it is the card that gets less, and somebody who had
 * cancelled was promised the days that are taken back: that is said plainly.
 */
import { SUBSCRIPTION_STATUS } from '@codex/constants';
import { formatPounds } from './pounds';

/** `space_closing_plans.money`, where each is explained. */
export type ClosingMoney =
  | 'paid_back'
  | 'nothing'
  | 'due_dropped'
  | 'own_choice'
  | 'bank_decides'
  | 'credit';

/** What was paid back of one plan, as its line on the list keeps it. */
export interface PaidBack {
  money: ClosingMoney;
  daysLeft: number;
  /** In all, in pence. */
  refundCents: number;
  /** One for each payment: what the member's statement shows. */
  refundParts: number[];
}

/** What our own row says of a plan, before Stripe is asked. */
export interface PlanStanding {
  status: string;
  /** It was set to end before its space began to close, by whomever. */
  wasSetToEnd: boolean;
  disputedAt: Date | null;
  /** Its portal's, when a creator left; a membership has none. */
  offSaleAt?: Date | null;
  currentPeriodEnd: Date;
}

/**
 * The case a plan will be, as far as our own row can tell. `unknown`: it was
 * set to end and its portal is off sale, and only Stripe knows who did it
 * first (`isSetToEndByMember`).
 */
export function moneyAhead(
  plan: PlanStanding
): 'paid_back' | 'nothing' | 'own_choice' | 'bank_decides' | 'unknown' {
  if (plan.disputedAt) return 'bank_decides';
  if (
    plan.status === SUBSCRIPTION_STATUS.PAST_DUE ||
    plan.status === SUBSCRIPTION_STATUS.PAUSED
  ) {
    return 'nothing';
  }
  if (!plan.wasSetToEnd) return 'paid_back';
  return plan.offSaleAt ? 'unknown' : 'own_choice';
}

/** "28 January 2027". */
export const closingDate = (at: Date): string =>
  at.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

const NOT_AGAIN = "You won't be charged again.";
const ARRIVES = 'usually arrives within 5 to 10 working days.';

const ownChoice = (periodEnd: Date): string =>
  `You had already cancelled, so the days up to ${closingDate(periodEnd)} are not paid back.`;

/** On the membership page, to somebody whose plan is still on the list. */
export function whileClosing(spaceName: string, plan: PlanStanding): string {
  const closing = `${spaceName} is closing. Your plan ends by itself`;
  switch (moneyAhead(plan)) {
    case 'paid_back':
      return `${closing}, and the days that are left are paid back.`;
    case 'bank_decides':
      return `${closing}. Your bank decides about the payment it is looking into.`;
    case 'own_choice':
      return `${closing}. ${ownChoice(plan.currentPeriodEnd)}`;
    case 'nothing':
    case 'unknown':
      return `${closing}, and nothing more is charged.`;
  }
}

/** What a member's own read of a plan carries of that: nothing else ever. */
export const closingNote = (
  space: { name: string | null; closingAt: Date | null },
  plan: PlanStanding
): { closingNote?: string } =>
  space.name && space.closingAt
    ? { closingNote: whileClosing(space.name, plan) }
    : {};

function paidBackSentence({ refundCents, refundParts, daysLeft }: PaidBack) {
  const days =
    daysLeft === 1
      ? 'the 1 day that was left'
      : `the ${daysLeft} days that were left`;
  const total = `${formatPounds(refundCents)} is being paid back to you for ${days}.`;
  if (refundParts.length < 2) return total;
  const parts = refundParts.map(formatPounds);
  const last = parts.pop();
  return `${total} It comes in ${refundParts.length} parts (${parts.join(', ')} and ${last}), one for each payment you made.`;
}

/**
 * The letter's sentence about the money. Never empty. `periodEnd`: the day the
 * plan was paid, or set, to run to.
 */
export function moneySentence(paid: PaidBack, periodEnd: Date): string {
  const toCard = `${paidBackSentence(paid)} It goes to the card you paid with and ${ARRIVES}`;
  const isRefunded = paid.refundCents > 0;
  switch (paid.money) {
    case 'paid_back':
      return `${toCard} ${NOT_AGAIN}`;
    case 'nothing':
      return NOT_AGAIN;
    case 'due_dropped':
      return "You won't be charged again, and the payment that was due is dropped.";
    case 'own_choice':
      return `${ownChoice(periodEnd)} ${NOT_AGAIN}`;
    case 'bank_decides':
      return isRefunded
        ? `${toCard} Your bank is looking into another payment of yours and decides about that money. ${NOT_AGAIN}`
        : `Your bank is looking into your payment and decides about that money. ${NOT_AGAIN}`;
    case 'credit':
      return isRefunded
        ? `${formatPounds(paid.refundCents)} is being paid back to the card you paid with, and ${ARRIVES} The rest was paid from credit, which can't go back to a card. ${NOT_AGAIN}`
        : `You paid for this time from credit, which can't go back to a card. ${NOT_AGAIN}`;
  }
}
