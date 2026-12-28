import { describe, expect, it } from 'vitest';
import {
  closingNote,
  moneySentence,
  type PaidBack,
  type PlanStanding,
  whileClosing,
} from '../space-closing-words';

const END = new Date('2027-01-28T09:00:00Z');
const paid = (over: Partial<PaidBack> = {}): PaidBack => ({
  money: 'paid_back',
  daysLeft: 18,
  refundCents: 581,
  refundParts: [581],
  ...over,
});

describe('moneySentence: the letter', () => {
  it.each<[string, Partial<PaidBack>, string]>([
    [
      'paid back',
      {},
      "£5.81 is being paid back to you for the 18 days that were left. It goes to the card you paid with and usually arrives within 5 to 10 working days. You won't be charged again.",
    ],
    [
      'one day left',
      { daysLeft: 1, refundCents: 33, refundParts: [33] },
      "£0.33 is being paid back to you for the 1 day that was left. It goes to the card you paid with and usually arrives within 5 to 10 working days. You won't be charged again.",
    ],
    [
      'two payments',
      { refundCents: 582, refundParts: [291, 291] },
      "£5.82 is being paid back to you for the 18 days that were left. It comes in 2 parts (£2.91 and £2.91), one for each payment you made. It goes to the card you paid with and usually arrives within 5 to 10 working days. You won't be charged again.",
    ],
    [
      'paused',
      { money: 'nothing', refundCents: 0, refundParts: [], daysLeft: 0 },
      "You won't be charged again.",
    ],
    [
      'a payment was due',
      { money: 'due_dropped', refundCents: 0, refundParts: [], daysLeft: 0 },
      "You won't be charged again, and the payment that was due is dropped.",
    ],
    [
      'they had cancelled',
      { money: 'own_choice', refundCents: 0, refundParts: [], daysLeft: 0 },
      "You had already cancelled, so the days up to 28 January 2027 are not paid back. You won't be charged again.",
    ],
    [
      'in dispute',
      { money: 'bank_decides', refundCents: 0, refundParts: [] },
      "Your bank is looking into your payment and decides about that money. You won't be charged again.",
    ],
    [
      'partly from credit',
      { money: 'credit', refundCents: 210, refundParts: [210] },
      "£2.10 is being paid back to the card you paid with, and usually arrives within 5 to 10 working days. The rest was paid from credit, which can't go back to a card. You won't be charged again.",
    ],
    [
      'all from credit',
      { money: 'credit', refundCents: 0, refundParts: [] },
      "You paid for this time from credit, which can't go back to a card. You won't be charged again.",
    ],
  ])('%s', (_, over, sentence) => {
    expect(moneySentence(paid(over), END)).toBe(sentence);
  });

  it('one payment in dispute beside one that is paid back: both are said', () => {
    const said = moneySentence(paid({ money: 'bank_decides' }), END);
    expect(said).toContain('£5.81 is being paid back');
    expect(said).toContain('Your bank is looking into another payment');
  });

  it('three payments are named one by one', () => {
    expect(
      moneySentence(
        paid({ refundCents: 600, refundParts: [100, 200, 300] }),
        END
      )
    ).toContain('in 3 parts (£1.00, £2.00 and £3.00)');
  });
});

describe('whileClosing: the membership page', () => {
  const plan = (over: Partial<PlanStanding> = {}): PlanStanding => ({
    status: 'active',
    wasSetToEnd: false,
    disputedAt: null,
    offSaleAt: null,
    currentPeriodEnd: END,
    ...over,
  });
  const NOTHING_MORE =
    'MARROW is closing. Your plan ends by itself, and nothing more is charged.';

  it.each<[string, Partial<PlanStanding>, string]>([
    [
      'running',
      {},
      'MARROW is closing. Your plan ends by itself, and the days that are left are paid back.',
    ],
    ['a payment due', { status: 'past_due' }, NOTHING_MORE],
    ['paused', { status: 'paused' }, NOTHING_MORE],
    [
      'in dispute, whatever else is true of it',
      { disputedAt: new Date(), status: 'past_due', wasSetToEnd: true },
      'MARROW is closing. Your plan ends by itself. Your bank decides about the payment it is looking into.',
    ],
    [
      'they had cancelled',
      { status: 'cancelling', wasSetToEnd: true },
      'MARROW is closing. Your plan ends by itself. You had already cancelled, so the days up to 28 January 2027 are not paid back.',
    ],
    [
      // Only Stripe knows who did it: no money is promised, and none denied.
      'set to end, and its portal is off sale',
      {
        status: 'cancelling',
        wasSetToEnd: true,
        offSaleAt: new Date(),
      },
      NOTHING_MORE,
    ],
  ])('%s', (_, over, sentence) => {
    expect(whileClosing('MARROW', plan(over))).toBe(sentence);
  });

  it('is on a plan only while its space is closing', () => {
    const at = (closingAt: Date | null) =>
      closingNote({ name: 'MARROW', closingAt }, plan());
    expect(at(null)).toEqual({});
    expect(at(new Date())).toEqual({
      closingNote: whileClosing('MARROW', plan()),
    });
  });
});
