/**
 * The Publish step's access group (Codex-a6ofh.2.4): its rules, on the one
 * value the draft session saves.
 */
import { describe, expect, it } from 'vitest';
import type { DraftAccess } from './draft-session.svelte';
import { priceText, readPrice, withKind, withPrice } from './publish-access';

const PAID: DraftAccess = { kind: 'paid', priceCents: 1200, tierIds: ['t1'] };

describe('withKind', () => {
  it('a kind with no price and no plans clears both', () => {
    for (const kind of ['free', 'followers', 'team'] as const) {
      expect(withKind(PAID, kind)).toEqual({
        kind,
        priceCents: 0,
        tierIds: [],
      });
    }
  });

  it('plans never read stay unread', () => {
    expect(withKind({ ...PAID, tierIds: null }, 'free')).toEqual({
      kind: 'free',
      priceCents: 0,
      tierIds: null,
    });
  });

  it('a kind that sells or is in plans keeps the price and the ticks', () => {
    expect(withKind(PAID, 'subscribers')).toEqual({
      kind: 'subscribers',
      priceCents: 1200,
      tierIds: ['t1'],
    });
  });
});

describe('withPrice', () => {
  it('reads pounds as pence, rounded', () => {
    expect(withPrice(PAID, '12').priceCents).toBe(1200);
    expect(withPrice(PAID, '4.995').priceCents).toBe(500);
  });

  it('what cannot be read is £0, as the form had it', () => {
    expect(withPrice(PAID, '').priceCents).toBe(0);
    expect(withPrice(PAID, 'abc').priceCents).toBe(0);
  });
});

describe('readPrice', () => {
  it.each([
    ['1,000', 100_000],
    ['12,345.50', 1_234_550],
    ['1,234,567', 123_456_700],
    ['£1,000', 100_000],
    ['£12', 1200],
    [' 12 ', 1200],
    ['1 000', 100_000],
    ['12,50', 1250],
    ['12.', 1200],
    ['.50', 50],
    ['', 0],
    ['£', 0],
  ])('reads %j as %i pence', (typed, pence) => {
    expect(readPrice(typed)).toBe(pence);
  });

  it.each([
    'abc',
    '12abc',
    '1,00,000',
    '0,500',
    '1.000,50',
    '1.2.3',
    '-5',
    '.',
  ])('cannot read %j, and never guesses at it', (typed) => {
    expect(readPrice(typed)).toBeNull();
  });

  it('reads a thousand rightly once its last digit is typed', () => {
    // Each keystroke of "1,000": £1 until the last, then £1,000.
    expect(['1', '1,', '1,0', '1,00', '1,000'].map(readPrice)).toEqual([
      100, 100, 100, 100, 100_000,
    ]);
  });

  it('reads back every price the field shows', () => {
    for (const pence of [0, 100, 499, 1250, 100_000, 10_000_000]) {
      expect(readPrice(priceText(pence))).toBe(pence);
    }
  });
});

describe('priceText', () => {
  it('says a price as the field shows it', () => {
    expect(priceText(1200)).toBe('12.00');
    expect(priceText(0)).toBe('0.00');
  });
});
