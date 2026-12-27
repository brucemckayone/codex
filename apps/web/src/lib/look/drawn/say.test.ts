import { describe, expect, it } from 'vitest';
import type { ForYouAccess } from '$lib/for-you/types';
import {
  farOf,
  holdsWords,
  howPiece,
  howPortal,
  numberWord,
  whatIs,
  whatPortal,
} from './say';

const NOBODY: ForYouAccess = {
  team: false,
  tierId: null,
  following: false,
  bought: [],
};
const read = (value: ForYouAccess) => ({ ok: true as const, value });
const paid = { id: 'p', isPurchasable: true, priceCents: 1299 };
const both = { ...paid, isTierGated: true, includedInTierIds: ['soul'] };

describe('what something is', () => {
  it('says how long, and only the kind when that is not known', () => {
    expect(whatIs('video', 1200)).toBe('Film, 20 min');
    expect(whatIs('audio', null)).toBe('Recording');
    expect(whatIs('written', 0)).toBe('Read');
    expect(whatIs('article', 60)).toBe('Read, 1 min');
  });

  it('counts one practice as one', () => {
    expect(whatPortal(0)).toBe('Portal');
    expect(whatPortal(1)).toBe('Portal, 1 practice');
    expect(whatPortal(4)).toBe('Portal, 4 practices');
  });
});

describe('what a portal holds', () => {
  it('is said as a sentence, its small numbers in words', () => {
    expect(holdsWords(4, 3)).toBe('Four practices, in three stages.');
    expect(holdsWords(1, 1)).toBe('One practice, in one stage.');
  });

  it('is in figures past ten, and never a word that is not a number', () => {
    expect(holdsWords(24, 10)).toBe('24 practices, in ten stages.');
    expect([0, 1, 10, 11].map(numberWord)).toEqual(['0', 'one', 'ten', '11']);
  });
});

describe('how far in', () => {
  it('says what is left', () => {
    const far = farOf({ positionSeconds: 300, durationSeconds: 1200 }, 1200);
    expect(far.at).toBeCloseTo(0.25);
    expect(far.left).toContain('15 min');
  });

  it('never says it has ended while it is under way', () => {
    const far = farOf({ positionSeconds: 1199, durationSeconds: 1200 }, 1200);
    expect(far.at).toBeLessThan(1);
    expect(far.left).toContain('1 min');
  });
});

describe('how a piece is had', () => {
  it('says the price, the plan, or both', () => {
    expect(howPiece(paid, read(NOBODY))).toContain('£12.99');
    const either = howPiece(both, read(NOBODY));
    expect(either).toContain('£12.99');
    expect(either).not.toBe(howPiece(paid, read(NOBODY)));
  });

  it('never offers a member the membership they have', () => {
    const member = read({ ...NOBODY, tierId: 'other' });
    const words = howPiece(both, member);
    expect(words).toContain('£12.99');
    expect(words).not.toMatch(/membership/i);
    const onlyPlan = {
      id: 'm',
      isTierGated: true,
      includedInTierIds: ['soul'],
    };
    expect(howPiece(onlyPlan, read(NOBODY))).toMatch(/membership/i);
    expect(howPiece(onlyPlan, member)).not.toMatch(/membership/i);
  });

  it('says nothing once it is open to them', () => {
    expect(howPiece(paid, read({ ...NOBODY, bought: ['p'] }))).toBeNull();
    expect(howPiece(both, read({ ...NOBODY, tierId: 'soul' }))).toBeNull();
    expect(howPiece({ id: 'f', isFree: true }, read(NOBODY))).toBeNull();
  });

  it('says nothing when what they hold was not read', () => {
    expect(howPiece(paid, { ok: false })).toBeNull();
  });
});

describe('how a portal is had', () => {
  const portal = {
    pageId: 'page',
    courseId: 'course',
    priceCents: 4900,
    includedInTierIds: ['soul'],
  };

  it('is open to a member whose plan holds it, and to nobody by a failed read', () => {
    const member = read({ ...NOBODY, tierId: 'soul' });
    expect(howPortal(portal, member, new Set())).toEqual({
      open: true,
      words: null,
    });
    expect(howPortal(portal, { ok: false }, new Set())).toEqual({
      open: false,
      words: null,
    });
  });

  it('says its price to somebody else', () => {
    const other = howPortal(
      portal,
      read({ ...NOBODY, tierId: 'x' }),
      new Set()
    );
    expect(other.open).toBe(false);
    expect(other.words).toContain('£49');
  });
});
