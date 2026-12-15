/**
 * The Portals page's model (Codex-4mxee.10.4; prototype H, kit/app.js
 * `bodyOne`, `filterChips`, `scope` for `view=portal`, kit/side.js's Portals
 * bar).
 */
import { describe, expect, it } from 'vitest';
import type { ForYouAccess, ForYouPortal } from '$lib/for-you/types';
import type { JourneyCardView } from '$lib/page-builder';
import { morePortals, nextPracticeOf, portalTakeOf, takeCounts } from './page';

const portal = (
  pageId: string,
  over: Partial<JourneyCardView> = {}
): JourneyCardView =>
  ({
    pageId,
    slug: pageId,
    title: pageId,
    kicker: null,
    tagline: null,
    courseId: `c-${pageId}`,
    courseSlug: `c-${pageId}`,
    priceCents: null,
    stageCount: 2,
    practiceCount: 4,
    featured: false,
    coverImageUrl: null,
    includedInTierIds: [],
    ...over,
  }) as JourneyCardView;

const visitor: ForYouAccess = {
  team: false,
  tierId: null,
  following: true,
  bought: [],
};

describe('what a portal takes, as the chips sort them', () => {
  it('open (yours, bought or on the plan), for members, or to buy', () => {
    const none = new Set<string>();
    expect(portalTakeOf(portal('a'), visitor, new Set(['a']))).toBe('open');
    expect(
      portalTakeOf(portal('b'), { ...visitor, bought: ['c-b'] }, none)
    ).toBe('open');
    expect(
      portalTakeOf(
        portal('c', { includedInTierIds: ['t1'] }),
        { ...visitor, tierId: 't1' },
        none
      )
    ).toBe('open');
    expect(portalTakeOf(portal('d'), visitor, none)).toBe('member');
    expect(portalTakeOf(portal('e', { priceCents: 4900 }), visitor, none)).toBe(
      'buy'
    );
  });

  it('counts each, so a chip shows only when it has any (H: a count of 0 is no chip)', () => {
    const list = [
      portal('a'),
      portal('b', { priceCents: 100 }),
      portal('c', { priceCents: 200 }),
    ];
    expect(takeCounts(list, visitor, new Set(['a']))).toEqual({
      open: 1,
      member: 0,
      buy: 2,
    });
  });
});

describe('More portals: the org’s that are not yours', () => {
  it('leaves out the portals you are in, keeping the org’s order', () => {
    const all = [portal('a'), portal('b'), portal('c')];
    expect(morePortals(all, new Set(['b'])).map((p) => p.pageId)).toEqual([
      'a',
      'c',
    ]);
  });
});

describe('the bar’s Next: the next practice of the portal you are walking', () => {
  const walking = (
    id: string,
    next: { title: string; slug: string | null } | null,
    lastActivityAt: string | null
  ) =>
    ({
      ...portal(id),
      status: 'in-progress',
      lastActivityAt,
      path: next
        ? {
            stages: [],
            done: 1,
            total: 4,
            minutesLeft: null,
            next: {
              contentId: `x-${id}`,
              slug: next.slug,
              title: next.title,
              contentType: 'audio',
              durationSeconds: null,
              thumbnailUrl: null,
              stageNumeral: 'I',
              stageName: 'One',
              stageGloss: null,
            },
          }
        : null,
    }) as unknown as ForYouPortal;

  it('the first portal in Your portal’s order with a next practice, to that practice', () => {
    const list = [
      walking(
        'old',
        { title: 'Old one', slug: 'old-one' },
        '2026-12-01T00:00:00Z'
      ),
      walking(
        'new',
        { title: 'The long exhale', slug: null },
        '2026-12-10T00:00:00Z'
      ),
    ];
    expect(nextPracticeOf(list)).toEqual({
      title: 'The long exhale',
      href: '/journeys/c-new/practice/x-new',
    });
  });

  it('none when no portal has a next practice', () => {
    expect(nextPracticeOf([walking('a', null, null)])).toBeNull();
    expect(nextPracticeOf([])).toBeNull();
  });
});
