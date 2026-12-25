// @vitest-environment node
/**
 * The sidebar's lists for people inside (Codex-4mxee.4.2).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PortalPath } from '$lib/for-you/portal-path';
import type { EnrolledCourseSummary } from '$lib/journeys/types';
import {
  historyLine,
  selectSidebarHistory,
  toSidebarPortals,
} from './sidebar-lists';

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
    historyClearedAt = null as string | null,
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
    historyClearedAt,
  } as unknown as Item;
}

// Prototype H's History says when: "Finished 3 days ago" (Codex-4mxee.4), in
// the app's relative-time words.
describe('historyLine', () => {
  afterEach(() => vi.useRealTimers());

  it('says when it was finished', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-14T12:00:00.000Z'));
    expect(historyLine('2026-12-11T12:00:00.000Z')).toBe('Finished 3 days ago');
    expect(historyLine('2026-12-13T12:00:00.000Z')).toBe('Finished yesterday');
  });
});

describe('toSidebarPortals', () => {
  // Prototype H's row: "2 of 4 practices" under the name (Codex-4mxee.4).
  it('says how far in practices, or that it is not begun or walked', () => {
    const [walking, begun, walked] = toSidebarPortals([
      {
        ...course('a', 'a', 50),
        progress: { ...course('a', 'a', 50).progress, done: 2, total: 4 },
      },
      {
        ...course('b', 'b', 0),
        progress: { ...course('b', 'b', 0).progress, status: 'not-started' },
      },
      {
        ...course('c', 'c', 100),
        progress: { ...course('c', 'c', 100).progress, status: 'completed' },
      },
    ]);
    expect(walking.howFar).toBe('2 of 4 practices');
    expect(begun.howFar).toBe('Not started');
    expect(walked.howFar).toBe('Finished');
  });

  // The piece page's portals block reads it (Codex-4mxee.9.2): "You are 2 of 4 in."
  it('carries the practices done and the total', () => {
    const [walking] = toSidebarPortals([
      {
        ...course('a', 'a', 50),
        progress: { ...course('a', 'a', 50).progress, done: 2, total: 4 },
      },
    ]);
    expect([walking.done, walking.total]).toEqual([2, 4]);
  });

  it('keeps the shelf’s order, with how far you are', () => {
    const list = toSidebarPortals([course('a', 'a', 40), course('b', 'b', 0)]);
    expect(list.map((p) => [p.slug, p.percent])).toEqual([
      ['a', 40],
      ['b', 0],
    ]);
  });

  it('carries how far in each stage where their path was read, and says nothing where it was not', () => {
    const path = {
      stages: [
        { id: 's1', name: 'Arriving', done: 2, total: 2 },
        { id: 's2', name: 'Staying', done: 1, total: 3 },
      ],
    } as unknown as PortalPath;
    const list = toSidebarPortals(
      [
        course('a', 'a', 60),
        course('b', 'b', 0),
        course('c', 'c', 0),
        course('d', 'd', 0),
      ],
      [
        { courseId: 'b', path: null },
        // A portal with nothing in it yet.
        { courseId: 'd', path: { stages: [] } as unknown as PortalPath },
        { courseId: 'a', path },
      ]
    );
    // The two numbers alone: this goes down with every page.
    expect(list[0]?.stages).toEqual([
      { done: 2, total: 2 },
      { done: 1, total: 3 },
    ]);
    expect(list[1]).not.toHaveProperty('stages');
    expect(list[2]).not.toHaveProperty('stages');
    expect(list[3]).not.toHaveProperty('stages');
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

  // Codex-4mxee.7.2: "Clear your history" in Your library clears this list too.
  it('drops what you finished before you cleared your history, and shows what came after', () => {
    const cleared = '2026-12-05T00:00:00Z';
    const list = selectSidebarHistory(
      [
        item('before', {
          completed: true,
          updatedAt: '2026-12-04T00:00:00Z',
          historyClearedAt: cleared,
        }),
        item('after', {
          completed: true,
          updatedAt: '2026-12-06T00:00:00Z',
          historyClearedAt: cleared,
        }),
      ],
      ORG
    );
    expect(list.map((e) => e.id)).toEqual(['after']);
  });
});
