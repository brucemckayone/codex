/**
 * A failed payment outside Your membership (Codex-4mxee.10.7; home-you U2
 * kit/you2.js): the dot's fact, read from the collections, and the calm line.
 */
import { describe, expect, it } from 'vitest';
import { dueBadgeLabel, dueKey, duePlans, payLine } from './payment-due';

const membership = (status: 'active' | 'past_due') => ({
  organizationId: 'org-1',
  status,
  tier: { id: 't', name: 'Circle', sortOrder: 1 },
});

describe('duePlans: the dot’s fact', () => {
  it('the membership past due, then each course plan past due', () => {
    const due = duePlans(membership('past_due'), {
      plans: [
        { id: 'cs-jade', status: 'past_due', title: 'The Jade Path' },
        { id: 'cs-moon', status: 'active', title: 'Thirteen Moons' },
      ],
    });
    expect(due).toEqual([
      { kind: 'membership', id: 'org-1', name: 'Circle' },
      { kind: 'course', id: 'cs-jade', name: 'The Jade Path' },
    ]);
    expect(dueKey(due)).toBe('membership:org-1|course:cs-jade');
  });

  it('nothing known, or nothing due: no dot, never a wrong one', () => {
    expect(duePlans(undefined, undefined)).toEqual([]);
    expect(duePlans(membership('active'), { plans: [] })).toEqual([]);
  });
});

describe('the words', () => {
  it('says one or several to a screen reader', () => {
    expect(dueBadgeLabel(1)).toBe('a payment needs you');
    expect(dueBadgeLabel(2)).toBe('2 payments need you');
  });

  it('For you: one plan, with and without Stripe’s next try', () => {
    const due = [{ kind: 'membership' as const, id: 'org-1', name: 'Circle' }];
    expect(payLine(due, '2026-12-04T09:00:00Z', 'foryou')).toEqual({
      text: 'Your last payment for Circle did not go through. Everything stays open while we try again on 4 December.',
      go: 'Change your card',
    });
    expect(payLine(due, null, 'foryou')?.text).toBe(
      'Your last payment for Circle did not go through. Everything stays open while we try again.'
    );
  });

  it('For you: several, named, with See them', () => {
    const due = [
      { kind: 'membership' as const, id: 'org-1', name: 'Circle' },
      { kind: 'course' as const, id: 'cs-jade', name: 'The Jade Path' },
    ];
    expect(payLine(due, null, 'foryou')).toEqual({
      text: 'Two payments did not go through, for Circle and The Jade Path. Everything stays open while we try your card again.',
      go: 'See them',
    });
  });

  it('a piece’s page: only the membership that opens it', () => {
    const course = [
      { kind: 'course' as const, id: 'cs-jade', name: 'The Jade Path' },
    ];
    expect(payLine(course, null, 'piece')).toBeNull();
    const member = [
      { kind: 'membership' as const, id: 'org-1', name: 'Circle' },
    ];
    expect(payLine(member, '2026-12-04T09:00:00Z', 'piece')?.text).toBe(
      'This is open with your membership. Its last payment did not go through, and we try again on 4 December.'
    );
  });

  it('nothing due: no line', () => {
    expect(payLine([], null, 'foryou')).toBeNull();
  });
});
