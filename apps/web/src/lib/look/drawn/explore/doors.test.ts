import { describe, expect, it } from 'vitest';
import type { ForYouPortal } from '$lib/for-you/types';
import type { TopicPortal } from '$lib/topics/page';
import * as m from '$paraglide/messages';
import { FOLLOWER, MEMBER } from './__fixtures__/pieces';
import { doorsOf } from './doors';

const portal = (pageId: string, over: Partial<TopicPortal> = {}) =>
  ({
    pageId,
    courseId: `c-${pageId}`,
    slug: pageId,
    title: pageId,
    priceCents: 4900,
    includedInTierIds: null,
    ...over,
  }) as TopicPortal;
const theirs = (pageId: string, status: ForYouPortal['status']) =>
  ({
    ...portal(pageId),
    status,
    lastActivityAt: null,
    completedPractices: 1,
    totalPractices: 4,
  }) as ForYouPortal;
const ok = <T>(value: T) => ({ ok: true as const, value });
const ids = (doors: ReturnType<typeof doorsOf>) =>
  doors.map(({ portal: { pageId } }) => pageId);

describe('the portals on Explore', () => {
  it('has the ones they are in first, then what is open, then the rest', () => {
    const all = [
      portal('sold'),
      portal('done'),
      portal('planned', { includedInTierIds: ['soul-path'] }),
      portal('going'),
    ];
    const mine = ok([
      theirs('done', 'completed'),
      theirs('going', 'in-progress'),
    ]);
    const doors = doorsOf(all, mine, ok(MEMBER));
    expect(ids(doors)).toEqual(['going', 'done', 'planned', 'sold']);
    expect(doors[0]?.how).toBeNull();
    expect(doors[3]?.how).toBe(m.drawn_how_keep({ price: '£49' }));
  });

  it('says no price and no way to pay when theirs were not read', () => {
    const all = [
      portal('sold'),
      portal('planned', { includedInTierIds: ['soul-path'] }),
    ];
    const doors = doorsOf(all, { ok: false }, ok(FOLLOWER));
    // One of them may be theirs: it is shown, and nothing is asked for it.
    expect(ids(doors)).toEqual(['sold', 'planned']);
    expect(doors.map(({ mine, how }) => [mine, how])).toEqual([
      [null, null],
      [null, null],
    ]);
  });

  it('holds eight, and no more than four of theirs', () => {
    const mine = Array.from({ length: 6 }, (_, i) =>
      theirs(`m${i}`, 'in-progress')
    );
    const all = Array.from({ length: 9 }, (_, i) => portal(`p${i}`));
    const doors = doorsOf(all, ok(mine), ok(FOLLOWER));
    expect(doors).toHaveLength(8);
    expect(doors.filter(({ mine: is }) => is)).toHaveLength(4);
  });
});
