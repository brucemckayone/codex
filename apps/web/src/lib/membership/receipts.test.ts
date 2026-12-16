/**
 * Your membership's receipts (Codex-4mxee.10.7; home-you U1/U2): one list,
 * newest first by the real date, across Stripe's cursor.
 */
import type { PlanInvoice } from '@codex/shared-types';
import { describe, expect, it } from 'vitest';
import type { PurchaseListItem } from '$lib/types';
import { isStripeHref, receiptsOf } from './receipts';

function invoice(
  id: string,
  paidAt: string,
  over: Partial<PlanInvoice> = {}
): PlanInvoice {
  return {
    id,
    kind: 'membership',
    planId: 'sub-1',
    planName: 'Circle',
    status: 'paid',
    amountCents: 499,
    currency: 'gbp',
    createdAt: paidAt,
    paidAt,
    receiptUrl: `https://invoice.stripe.com/i/${id}`,
    ...over,
  };
}

function purchase(
  id: string,
  createdAt: string,
  over: Partial<PurchaseListItem> = {}
): PurchaseListItem {
  return {
    id,
    customerId: 'u-1',
    createdAt,
    kind: 'course',
    contentId: null,
    contentTitle: null,
    courseId: 'course-1',
    courseTitle: 'Bone Deep',
    amountCents: 87600,
    status: 'completed',
    disputedAt: null,
    ...over,
  };
}

describe('receiptsOf', () => {
  it('one list, newest first, purchases where their dates fall', () => {
    const list = receiptsOf(
      [
        invoice('in_nov', '2026-11-14T00:00:00Z'),
        invoice('in_oct', '2026-10-14T00:00:00Z'),
      ],
      false,
      [
        purchase('p-1', '2026-11-02T00:00:00Z'),
        purchase('p-2', '2026-09-02T00:00:00Z'),
      ]
    );
    expect(list.map((r) => r.key)).toEqual(['in_nov', 'p-1', 'in_oct', 'p-2']);
    expect(list[1]).toMatchObject({
      what: 'Bone Deep',
      kind: 'Portal',
      state: 'paid',
      source: { type: 'purchase', id: 'p-1' },
    });
  });

  it('while Stripe has more, a purchase older than every invoice loaded waits', () => {
    const page = [
      invoice('in_nov', '2026-11-14T00:00:00Z'),
      invoice('in_oct', '2026-10-14T00:00:00Z'),
    ];
    const bought = [
      purchase('p-old', '2026-01-02T00:00:00Z'),
      purchase('p-new', '2026-10-20T00:00:00Z'),
    ];
    expect(receiptsOf(page, true, bought).map((r) => r.key)).toEqual([
      'in_nov',
      'p-new',
      'in_oct',
    ]);
    expect(receiptsOf(page, false, bought).map((r) => r.key)).toEqual([
      'in_nov',
      'p-new',
      'in_oct',
      'p-old',
    ]);
  });

  it('a payment that did not go through, a refund, and what is not a receipt', () => {
    const list = receiptsOf(
      [
        invoice('in_due', '2026-12-01T00:00:00Z', {
          status: 'open',
          paidAt: null,
          kind: 'course',
          planName: 'The Jade Path',
        }),
      ],
      false,
      [
        purchase('p-ref', '2026-01-20T00:00:00Z', {
          kind: 'content',
          courseTitle: null,
          contentTitle: 'How a huipil is read',
          status: 'refunded',
          amountCents: 600,
        }),
        purchase('p-pending', '2026-02-01T00:00:00Z', { status: 'pending' }),
      ]
    );
    expect(list.map((r) => [r.key, r.state, r.kind])).toEqual([
      ['in_due', 'open', 'Portal plan'],
      ['p-ref', 'refunded', 'Piece'],
    ]);
  });

  it('never links a receipt anywhere but Stripe', () => {
    const [bad] = receiptsOf(
      [
        invoice('in_x', '2026-11-14T00:00:00Z', {
          receiptUrl: 'javascript:alert(1)',
        }),
      ],
      false,
      []
    );
    expect(bad?.source).toEqual({ type: 'invoice', url: null });
  });
});

describe('isStripeHref', () => {
  it('Stripe’s pages over https only', () => {
    expect(isStripeHref('https://invoice.stripe.com/i/abc')).toBe(true);
    expect(isStripeHref('https://pay.stripe.com/receipts/x')).toBe(true);
    expect(isStripeHref('http://invoice.stripe.com/i/abc')).toBe(false);
    expect(isStripeHref('https://stripe.com.evil.test/x')).toBe(false);
    expect(isStripeHref('https://evilstripe.com/x')).toBe(false);
    expect(isStripeHref(null)).toBe(false);
  });
});
