/**
 * Your membership's receipts (Codex-4mxee.10.7; home-you U1/U2, kit/you.js
 * `receiptsOf`): every plan's payments at the org (Stripe's invoices, by
 * cursor) and what was bought here (our purchases), in ONE list, newest
 * first, by the real date (the owner's answer, U1).
 *
 * THE MERGE ACROSS A CURSOR. Stripe hands invoices a page at a time and
 * cannot count them. A purchase older than the oldest invoice loaded may sit
 * below invoices not loaded yet, so it waits until those are loaded (or there
 * are none left); a purchase as new or newer joins the list where its date
 * falls. So the list never shows a row above one that is newer.
 */
import type { PlanInvoice } from '@codex/shared-types';
import type { PurchaseListItem } from '$lib/types';
import { formatSentenceDate } from '$lib/utils/format';
import * as m from '$paraglide/messages';

export type ReceiptState = 'paid' | 'open' | 'refunded';

export interface Receipt {
  /** A stable key: the invoice's or the purchase's id. */
  key: string;
  /** ISO: when it was paid, or made. */
  at: string;
  what: string;
  kind: string;
  cents: number;
  state: ReceiptState;
  /** Where its receipt is: an invoice's own page, or a purchase's (read on press). */
  source:
    | { type: 'invoice'; url: string | null }
    | { type: 'purchase'; id: string };
}

/** A receipt link the page may follow: Stripe's own pages, over https. */
export function isStripeHref(href: string | null | undefined): href is string {
  if (!href) return false;
  try {
    const url = new URL(href);
    return (
      url.protocol === 'https:' &&
      (url.hostname === 'stripe.com' || url.hostname.endsWith('.stripe.com'))
    );
  } catch {
    return false;
  }
}

function fromInvoice(invoice: PlanInvoice): Receipt {
  return {
    key: invoice.id,
    at: invoice.paidAt ?? invoice.createdAt,
    what: invoice.planName,
    kind:
      invoice.kind === 'course'
        ? m.membership_rc_course_plan()
        : m.membership_rc_membership(),
    cents: invoice.amountCents,
    state: invoice.status === 'paid' ? 'paid' : 'open',
    source: {
      type: 'invoice',
      url: isStripeHref(invoice.receiptUrl) ? invoice.receiptUrl : null,
    },
  };
}

/** Bought and paid (or paid and refunded): a pending or failed one is not a receipt. */
function fromPurchase(purchase: PurchaseListItem): Receipt | null {
  if (purchase.status !== 'completed' && purchase.status !== 'refunded') {
    return null;
  }
  const what = purchase.contentTitle ?? purchase.courseTitle;
  if (!what) return null;
  return {
    key: purchase.id,
    at: purchase.createdAt,
    what,
    kind:
      purchase.kind === 'course'
        ? m.membership_rc_portal()
        : m.membership_rc_piece(),
    cents: purchase.amountCents,
    state: purchase.status === 'refunded' ? 'refunded' : 'paid',
    source: { type: 'purchase', id: purchase.id },
  };
}

const time = (iso: string) => new Date(iso).getTime();

/**
 * The one list, newest first. `moreInvoices`: Stripe has more pages, so a
 * purchase older than every invoice loaded waits for them.
 */
export function receiptsOf(
  invoices: readonly PlanInvoice[],
  moreInvoices: boolean,
  purchases: readonly PurchaseListItem[]
): Receipt[] {
  const fromStripe = invoices.map(fromInvoice);
  const floor = moreInvoices
    ? Math.min(...fromStripe.map((receipt) => time(receipt.at)))
    : Number.NEGATIVE_INFINITY;
  const bought = purchases
    .map(fromPurchase)
    .filter(
      (receipt): receipt is Receipt =>
        receipt !== null && time(receipt.at) >= floor
    );
  return [...fromStripe, ...bought]
    .map((receipt, index) => ({ receipt, index }))
    .sort(
      (a, b) => time(b.receipt.at) - time(a.receipt.at) || a.index - b.index
    )
    .map(({ receipt }) => receipt);
}

/** The words of a receipt's state. */
export function stateWords(state: ReceiptState): string {
  if (state === 'open') return m.membership_rc_open();
  if (state === 'refunded') return m.membership_rc_refunded();
  return m.membership_rc_paid();
}

/** "14 November", or "14 October 2025" in another year. */
export const receiptDate = (iso: string) => formatSentenceDate(iso);

/** How many rows the list shows before Show all. */
export const RECEIPTS_SHOWN = 6;
