/**
 * Your membership inside the org (Codex-4mxee.10.7, home-you MERGE.md U1/U2):
 * what ecom-api's billing reads return. Amounts are pence; dates are ISO.
 */

/** A card, as the membership page names it. */
export interface PlanCard {
  brand: string;
  last4: string;
  expMonth: number;
  expYear: number;
}

/**
 * The card one of the viewer's plans pays with
 * (`GET /subscriptions/payment-method`). Each plan's own: two plans can pay
 * with two cards.
 */
export interface PlanPaymentMethod {
  kind: 'membership' | 'course';
  /** Our row id: the membership's, or the course subscription's. */
  id: string;
  /** The tier's name, or the course's title. */
  planName: string;
  status: string;
  /** Null when nothing is on file, or what pays is not a card. */
  card: PlanCard | null;
  /**
   * What pays: the plan's own payment method (set by its Checkout; `card`
   * is null when that is not a card), or the customer's default it falls
   * back to. Null when neither is on file.
   */
  cardSource: 'plan' | 'customer' | null;
  /** When Stripe next tries a payment that is due; null when none is. */
  nextAttempt: string | null;
  /**
   * A change of billing that waits for the period's end (a course plan's
   * move to monthly, or the membership's), read from Stripe; null when none
   * waits. Stay yearly calls a course plan's off.
   */
  waitingBilling: WaitingPlanBilling | null;
}

/** What a waiting change of billing lands on, and when. */
export interface WaitingPlanBilling {
  interval: 'month' | 'year';
  /** What each period bills from then. */
  amountCents: number;
  /** The renewal it lands at. */
  effectiveAt: string;
}

/** One invoice of the viewer's plans at an org (`GET /subscriptions/invoices`). */
export interface PlanInvoice {
  /** Stripe's invoice id: a stable key for the list. */
  id: string;
  kind: 'membership' | 'course';
  /** Our plan row's id. */
  planId: string;
  planName: string;
  status: 'paid' | 'open';
  /** Paid: what was paid. Open: what is due. */
  amountCents: number;
  currency: string;
  /** When Stripe made it: the list's order. */
  createdAt: string;
  /** When it was paid; null while open. */
  paidAt: string | null;
  /** Stripe's hosted page: a paid invoice's receipt, an open one's Pay. */
  receiptUrl: string | null;
}

/** A page of invoices. Stripe lists by cursor and cannot count them. */
export interface PlanInvoicePage {
  items: PlanInvoice[];
  /** Pass back as `cursor` for the next page; null on the last. */
  nextCursor: string | null;
}

/**
 * What moving a course plan to the other billing costs
 * (`POST /subscriptions/courses/:id/preview-billing-change`), as the
 * membership's `TierChangePreview` says it. Pass `prorationDate`, `quote` and
 * `newRecurringAmountCents` back to the change unchanged: it refuses a stale
 * one.
 */
export interface CoursePlanBillingPreview {
  /** What is charged today. Into yearly: the year, less what is left of the month. */
  amountDueCents: number;
  /** Every line of today's invoice; they add up to `amountDueCents`. */
  prorationLineItems: Array<{
    description: string | null;
    amountCents: number;
  }>;
  /** What each new period bills. */
  newRecurringAmountCents: number;
  newRecurringInterval: 'month' | 'year';
  /** Unix seconds: when the preview was made. */
  prorationDate: number;
  /** `now`: into yearly, a new year starts today. `period_end`: out of yearly. */
  takesEffect: 'now' | 'period_end';
  /** When the new price is first billed (ISO). */
  nextBillAt: string;
  /** Into yearly: the figures shown, re-checked before the write. */
  quote?: string;
}

/** `GET /purchases/:id/receipt`: where the purchase's Stripe receipt is. */
export interface PurchaseReceipt {
  receiptUrl: string;
}
