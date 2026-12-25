/** A price or a plan is offered for a closed portal only when nothing holds it back. */
import { describe, expect, it } from 'vitest';
import { heldWords, wayBackOf } from './way-back';

describe('a portal that is closed to them', () => {
  it('has a way back in when it was said that nothing holds it', () => {
    expect(wayBackOf({ open: false, disputeHold: null })).toEqual({
      kind: 'offer',
    });
    expect(wayBackOf({ noPath: 'closed', disputeHold: null })).toEqual({
      kind: 'offer',
    });
  });

  it.each([
    'purchase_dispute',
    'subscription_dispute',
  ] as const)('offers nothing while a payment is looked into (%s), whatever else was said', (disputeHold) => {
    const held = { kind: 'held', by: disputeHold };
    expect(wayBackOf({ open: false, disputeHold })).toEqual(held);
    expect(wayBackOf({ disputeHold })).toEqual(held);
    expect(wayBackOf({ open: true, disputeHold })).toEqual(held);
  });

  it('offers nothing when nobody said whether anything holds it', () => {
    expect(wayBackOf({ open: false })).toEqual({ kind: 'unsaid' });
    expect(wayBackOf({ noPath: 'closed' })).toEqual({ kind: 'unsaid' });
  });
});

it('is nothing for a portal that is open, or of which nothing was said', () => {
  expect(wayBackOf({ open: true, disputeHold: null })).toBeNull();
  expect(wayBackOf({ disputeHold: null })).toBeNull();
  expect(wayBackOf({})).toBeNull();
  // Its path was not read: that is no word about whether it is open.
  expect(wayBackOf({ noPath: 'failed' })).toBeNull();
});

it('says what the Library has always said', () => {
  expect(heldWords()).toBe('Paused: payment dispute');
});
