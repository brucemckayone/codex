/**
 * One plan of a closing space: ended at Stripe, its unused days paid back, its
 * member told. Each step is written down before the next, so a closing that
 * stopped anywhere goes on from there:
 *
 * - not ended yet: it is ended now, and its days are counted from now;
 * - ended, not paid back: Stripe's own end time is on the line, and whether
 *   its member had set it to end, so the amount is the same;
 * - paid back, not written down: Stripe is asked for the payment's refunds
 *   first, and ours carry this line's id. An idempotency key alone would stop
 *   helping after 24 hours;
 * - told: the letter is claimed before it is sent, so at most one goes.
 *
 * It knows no database: what it writes down goes through a {@link ClosingLedger}.
 */
import { issueRefund, resolveInvoiceCharge } from '@codex/payments';
import { InternalServiceError } from '@codex/service-errors';
import type Stripe from 'stripe';
import { OFF_SALE_COMMENT } from './course-billing-wait';
import { creditCoveredCents } from './credit-paid-invoice';
import { cancelNow } from './plan-for-nobody';
import type { PaidBack } from './space-closing-words';
import { type BoughtDays, unusedOf } from './unused-days';

/** On each refund of ours: the line of the list it was made for. */
export const CLOSING_REFUND_KEY = 'codex_space_closing';

/** Whether a closing space made it: its own letter tells of it, and no other. */
export const isClosingRefund = ({
  metadata,
}: Pick<Stripe.Refund, 'metadata'>): boolean =>
  metadata?.[CLOSING_REFUND_KEY] !== undefined;

/** A bill's lines Stripe sends along; a longer bill is read page by page. */
const LINES_PER_PAGE = 100;

export interface ClosingLine {
  id: string;
  organizationId: string;
  stripeSubscriptionId: string;
  state: 'listed' | 'ended' | 'paid_back';
  /** By Stripe's clock; null while it is `listed`. */
  endedAt: Date | null;
  setToEndByMember: boolean;
  /** It was set to end when the closing began, by whomever. */
  wasSetToEnd: boolean;
  /** When its portal went off sale, for its creator left; null for all else. */
  offSaleAt: Date | null;
}

/** What Stripe said of a plan as it was ended. */
export interface Ending {
  at: Date;
  setToEndByMember: boolean;
}

/** Where a line's steps are written down. Each moves it on once. */
export interface ClosingLedger {
  ended(lineId: string, ending: Ending): Promise<void>;
  paidBack(lineId: string, paid: PaidBack): Promise<void>;
  /** The line as it stands, for the one caller that may write the letter. */
  claimLetter(
    lineId: string
  ): Promise<(PaidBack & { endedAt: Date }) | undefined>;
}

export interface ClosingDeps {
  stripe: Stripe;
  ledger: ClosingLedger;
  environment: string;
  obs: { error(message: string, metadata?: Record<string, unknown>): void };
  /** Sends the letter. It may not fail: the claim is not given back. */
  tell(line: ClosingLine, paid: PaidBack & { endedAt: Date }): void;
}

export async function closePlan(
  deps: ClosingDeps,
  line: ClosingLine
): Promise<void> {
  if (line.state !== 'paid_back') {
    let ending: Ending | undefined = line.endedAt
      ? { at: line.endedAt, setToEndByMember: line.setToEndByMember }
      : undefined;
    if (!ending) {
      ending = await endAtStripe(deps.stripe, line);
      await deps.ledger.ended(line.id, ending);
    }
    const isDueDropped = await dropOpenBills(deps.stripe, line);
    const paid = await payBack(deps, line, ending);
    if (paid.money === 'nothing' && isDueDropped) paid.money = 'due_dropped';
    await deps.ledger.paidBack(line.id, paid);
  }
  const told = await deps.ledger.claimLetter(line.id);
  if (told) deps.tell(line, told);
}

/**
 * Whether it was its member who had set the plan to end. A portal's plan is
 * also set to end by the space, when the portal's creator leaves it
 * (`cancelForCoursesOffSale`): every plan of that portal that wasn't set to end
 * by then, so a date before that is its member's. Where the dates can't say,
 * it was the space.
 */
export function isSetToEndByMember(
  { wasSetToEnd, offSaleAt }: ClosingLine,
  live: Pick<Stripe.Subscription, 'canceled_at' | 'cancellation_details'>
): boolean {
  if (!wasSetToEnd) return false;
  if (live.cancellation_details?.comment === OFF_SALE_COMMENT) return false;
  if (!offSaleAt) return true;
  return (
    typeof live.canceled_at === 'number' &&
    live.canceled_at * 1000 < offSaleAt.getTime()
  );
}

async function endAtStripe(stripe: Stripe, line: ClosingLine): Promise<Ending> {
  const live = await stripe.subscriptions.retrieve(line.stripeSubscriptionId);
  const ended =
    (await cancelNow(stripe, line.stripeSubscriptionId, live, {
      comment: 'Its space was closed by its owner',
      idempotencyKey: `space_closing_end_${line.id}`,
    })) ?? live;
  if (typeof ended.ended_at !== 'number') {
    throw new InternalServiceError('Stripe ended a plan and gave no end time', {
      closingPlanId: line.id,
    });
  }
  return {
    at: new Date(ended.ended_at * 1000),
    setToEndByMember: isSetToEndByMember(line, live),
  };
}

/**
 * A bill that was due stays open when its plan is cancelled: Stripe stops
 * collecting it by itself, and a draft one too
 * (https://docs.stripe.com/billing/subscriptions/cancel), but its page can
 * still be paid. One whose payment is under way refuses this, and the line is
 * tried again. Says whether there was one.
 */
async function dropOpenBills(
  stripe: Stripe,
  line: ClosingLine
): Promise<boolean> {
  const open = await stripe.invoices.list({
    subscription: line.stripeSubscriptionId,
    status: 'open',
    limit: 100,
  });
  for (const { id } of open.data) {
    if (!id) continue;
    await stripe.invoices.voidInvoice(
      id,
      {},
      { idempotencyKey: `space_closing_void_${id}` }
    );
  }
  return open.data.length > 0;
}

/** The days a bill bought, all of its lines. */
async function boughtDays(
  stripe: Stripe,
  invoice: Stripe.Invoice
): Promise<BoughtDays[]> {
  let lines = invoice.lines.data;
  if (invoice.lines.has_more && invoice.id) {
    lines = [];
    let after: string | undefined;
    for (;;) {
      const page = await stripe.invoices.listLineItems(invoice.id, {
        limit: LINES_PER_PAGE,
        ...(after && { starting_after: after }),
      });
      lines.push(...page.data);
      after = page.data.at(-1)?.id;
      if (!page.has_more || !after) break;
    }
  }
  return lines.map(({ amount, discount_amounts, period }) => ({
    // What the line cost after its discounts, as the bill's total has it.
    amountCents:
      amount - (discount_amounts ?? []).reduce((sum, d) => sum + d.amount, 0),
    start: period.start,
    end: period.end,
  }));
}

/** Did not go through: it gave nothing back. */
const isVoidRefund = ({ status }: Stripe.Refund): boolean =>
  status === 'failed' || status === 'canceled';

/**
 * Pays back the unused days of every paid bill of the plan, each on its own
 * payment. Safe to run again: see the head of this file.
 */
async function payBack(
  deps: ClosingDeps,
  line: ClosingLine,
  ending: Ending
): Promise<PaidBack> {
  const { stripe } = deps;
  const paid: PaidBack = {
    money: 'nothing',
    daysLeft: 0,
    refundCents: 0,
    refundParts: [],
  };
  if (ending.setToEndByMember) return { ...paid, money: 'own_choice' };

  const at = ending.at.getTime() / 1000;
  let isBankDeciding = false;
  let creditCents = 0;
  // Newest first. Those of periods that are over buy no day that is left.
  const bills = await stripe.invoices.list({
    subscription: line.stripeSubscriptionId,
    status: 'paid',
    limit: 100,
  });
  for (const invoice of bills.data) {
    const lines = await boughtDays(stripe, invoice);
    const credit = creditCoveredCents(invoice);
    const { cents: creditUnused, days } = unusedOf(
      { lines, paidCents: credit, refundedCents: 0 },
      at
    );
    if (days === 0) continue;

    const back = await refundUnused(deps, line, invoice, lines, at);
    if (back === 'bank_decides') isBankDeciding = true;
    else if (back > 0) {
      paid.refundCents += back;
      paid.refundParts.push(back);
    }
    creditCents += creditUnused;
    if (back !== 0 || creditUnused > 0) {
      paid.daysLeft = Math.max(paid.daysLeft, days);
    }
  }

  if (creditCents > 0) {
    // Nothing goes back on a balance: that would pay their next bill in any
    // space. Support pays it back outside Stripe, as for a revived plan.
    deps.obs.error(
      "Closing a space: customer credit paid some or all of a plan's unused days, and support must pay that part back outside Stripe",
      {
        errorId: crypto.randomUUID(),
        closingPlanId: line.id,
        organizationId: line.organizationId,
        stripeSubscriptionId: line.stripeSubscriptionId,
        creditNotReturnedCents: creditCents,
        cardRefundedCents: paid.refundCents,
      }
    );
  }
  if (isBankDeciding) paid.money = 'bank_decides';
  else if (creditCents > 0) paid.money = 'credit';
  else if (paid.refundCents > 0) paid.money = 'paid_back';
  return paid;
}

/** What one payment gives back, in pence; or that its bank decides. */
async function refundUnused(
  deps: ClosingDeps,
  line: ClosingLine,
  invoice: Stripe.Invoice,
  lines: BoughtDays[],
  endedAt: number
): Promise<number | 'bank_decides'> {
  const { stripe } = deps;
  if (invoice.amount_paid <= 0) return 0;
  const chargeId = await resolveInvoiceCharge(stripe, invoice);
  if (!chargeId) {
    throw new InternalServiceError(
      "A closing space's paid bill has no charge to pay back",
      { closingPlanId: line.id, invoiceId: invoice.id }
    );
  }
  const { data: refunds } = await stripe.refunds.list({
    charge: chargeId,
    limit: 100,
  });
  // Whatever became of it: one that failed is on support's list by its own
  // event, and is not made a second time here.
  const ours = refunds.find(
    ({ metadata }) => metadata?.[CLOSING_REFUND_KEY] === line.id
  );
  if (ours) return ours.amount;

  const refundedCents = refunds
    .filter((refund) => !isVoidRefund(refund))
    .reduce((sum, { amount }) => sum + amount, 0);
  const { cents } = unusedOf(
    { lines, paidCents: invoice.amount_paid, refundedCents },
    endedAt
  );
  if (cents === 0) return 0;
  try {
    const made = await issueRefund(stripe, {
      chargeId,
      amountCents: cents,
      // None of Stripe's three reasons is this one.
      reason: null,
      idempotencyKey: `space_closing_refund_${line.id}_${invoice.id}`,
      environment: deps.environment,
      metadata: { [CLOSING_REFUND_KEY]: line.id },
    });
    return made.amountCents ?? 0;
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code !== 'charge_disputed') {
      throw error;
    }
    // Lost: the bank gave it all back already. Otherwise it is still to say.
    const { data } = await stripe.disputes.list({ charge: chargeId, limit: 1 });
    return data[0]?.status === 'lost' ? 0 : 'bank_decides';
  }
}
