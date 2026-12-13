// @vitest-environment node
/**
 * The sidebar's lists for people inside (Codex-4mxee.4.2).
 */
import { describe, expect, it } from 'vitest';
import type { EnrolledCourseSummary } from '$lib/journeys/types';
import { selectSidebarHistory, toSidebarPortals } from './sidebar-lists';

const ORG = 'org-1';

function course(
  id: string,
  slug: string | null,
  percent: number
): EnrolledCourseSummary {
  return {
    course: {
      id,
      slug,
      title: `Portal ${id}`,
      organizationSlug: 'marrow',
      kicker: null,
      lede: null,
      guideName: null,
      coverImageUrl: null,
    },
    progress: {
      done: 0,
      total: 10,
      percent,
      status: 'in-progress',
      lastCompletedAt: null,
      nextPracticeSlug: null,
      nextPracticeTitle: null,
    },
  } as unknown as EnrolledCourseSummary;
}

type Item = Parameters<typeof selectSidebarHistory>[0][number];

function item(
  id: string,
  {
    org = ORG,
    completed = false,
    updatedAt = '2026-12-01T10:00:00Z',
    practiceCompletedAt = null as string | null,
    progress = true,
  } = {}
): Item {
  return {
    content: {
      id,
      slug: `piece-${id}`,
      title: `Piece ${id}`,
      description: '',
      thumbnailUrl: null,
      contentType: 'video',
      durationSeconds: 60,
      organizationId: org,
      organizationSlug: 'marrow',
    },
    accessType: 'purchased',
    purchase: null,
    progress: progress
      ? {
          positionSeconds: 30,
          durationSeconds: 60,
          completed,
          percentComplete: completed ? 100 : 50,
          updatedAt,
          practiceCompletedAt,
          dismissedAt: null,
        }
      : null,
    journeys: [],
  } as unknown as Item;
}

describe('toSidebarPortals', () => {
  it('keeps the shelf’s order, with how far you are', () => {
    const list = toSidebarPortals([course('a', 'a', 40), course('b', 'b', 0)]);
    expect(list.map((p) => [p.slug, p.percent])).toEqual([
      ['a', 40],
      ['b', 0],
    ]);
  });

  it('drops a portal with no page to open', () => {
    expect(toSidebarPortals([course('a', null, 10)])).toEqual([]);
  });

  it('holds the percent between 0 and 100, whole', () => {
    const [p] = toSidebarPortals([course('a', 'a', 101.6)]);
    expect(p?.percent).toBe(100);
  });
});

describe('selectSidebarHistory', () => {
  it('lists what you finished here, newest first', () => {
    const list = selectSidebarHistory(
      [
        item('old', { completed: true, updatedAt: '2026-11-01T00:00:00Z' }),
        item('new', { completed: true, updatedAt: '2026-12-10T00:00:00Z' }),
      ],
      ORG
    );
    expect(list.map((e) => e.id)).toEqual(['new', 'old']);
  });

  it('leaves what is under way to Continue, and what was never started', () => {
    const list = selectSidebarHistory(
      [item('going'), item('never', { progress: false })],
      ORG
    );
    expect(list).toEqual([]);
  });

  it('counts a practice marked done, at the time it was marked', () => {
    const [entry] = selectSidebarHistory(
      [item('done', { practiceCompletedAt: '2026-12-05T00:00:00Z' })],
      ORG
    );
    expect(entry?.finishedAt).toBe('2026-12-05T00:00:00Z');
  });

  it('shows only this org’s pieces', () => {
    expect(
      selectSidebarHistory(
        [item('there', { org: 'org-2', completed: true })],
        ORG
      )
    ).toEqual([]);
  });

  it('shows five at most', () => {
    const items = Array.from({ length: 8 }, (_, i) =>
      item(`p${i}`, {
        completed: true,
        updatedAt: `2026-12-0${i + 1}T00:00:00Z`,
      })
    );
    expect(selectSidebarHistory(items, ORG)).toHaveLength(5);
  });
});
