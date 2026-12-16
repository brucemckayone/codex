/**
 * Your portal's path (prototype H, kit/portal.js `pathOf`): its stages, where
 * the person is in each, and the next practice, from the portal's dashboard.
 */
import { describe, expect, test } from 'vitest';
import type { CourseDashboardData } from '$lib/journeys/types';
import { portalPathOf, romanOf } from './portal-path';

type Practice = CourseDashboardData['stages'][number]['practices'][number];

const practice = (
  id: string,
  sortOrder: number,
  over: Partial<Practice> = {}
): Practice => ({
  contentId: id,
  slug: `${id}-slug`,
  title: `Practice ${id}`,
  contentType: 'audio',
  durationSeconds: 600,
  thumbnailUrl: null,
  sortOrder,
  ...over,
});

function dashboard(
  done: string[],
  over: Partial<Practice> = {}
): CourseDashboardData {
  return {
    course: { id: 'c1', slug: 'bone-deep', title: 'Bone Deep' },
    enrollment: {
      courseId: 'c1',
      enrolledAt: '2026-12-01T00:00:00.000Z',
      lastActivityAt: null,
      completedAt: null,
    },
    // Out of order on purpose: the path follows sortOrder, not the wire.
    stages: [
      {
        id: 's2',
        name: 'Listening',
        gloss: 'Hear what is there.',
        sortOrder: 2,
        practices: [practice('c', 0, over)],
      },
      {
        id: 's1',
        name: 'Arriving',
        gloss: null,
        sortOrder: 1,
        practices: [
          practice('b', 1),
          practice('a', 0, { contentType: 'written' }),
        ],
      },
    ],
    completions: done.map((contentId) => ({
      contentId,
      completedAt: '2026-12-10T00:00:00.000Z',
      source: 'manual' as const,
    })),
  } as unknown as CourseDashboardData;
}

describe('portalPathOf', () => {
  test('stages in order, each with its dots, count and state', () => {
    const path = portalPathOf(dashboard(['a', 'b']));
    expect(
      path.stages.map((s) => [s.numeral, s.name, s.done, s.total, s.state])
    ).toEqual([
      ['I', 'Arriving', 2, 2, 'done'],
      ['II', 'Listening', 0, 1, 'now'],
    ]);
    expect(path.stages[0].dots).toEqual(['done', 'done']);
    expect(path.stages[1].dots).toEqual(['next']);
    expect(path.done).toBe(2);
    expect(path.total).toBe(3);
  });

  test('the next practice is the first not done, with its stage', () => {
    const path = portalPathOf(dashboard(['a']));
    expect(path.next).toMatchObject({
      contentId: 'b',
      slug: 'b-slug',
      stageNumeral: 'I',
      stageName: 'Arriving',
    });
    expect(path.stages[0].dots).toEqual(['done', 'next']);
    expect(path.stages[1].state).toBe('later');
  });

  test('minutes left add up what is not done, or say nothing when a length is unknown', () => {
    expect(portalPathOf(dashboard(['a'])).minutesLeft).toBe(20);
    expect(
      portalPathOf(dashboard(['a'], { durationSeconds: null })).minutesLeft
    ).toBeNull();
  });

  // Bone Deep's shape (Codex-4mxee.10.4 round 4): an article with no media
  // as the last practice still to walk counts by its reading time (the
  // dashboard's `readingSeconds`, @codex/content's articleReadingSeconds).
  test('an article still to walk counts by its reading time; with none, nothing is said', () => {
    const boneDeep = {
      ...dashboard(['a', 'b']),
      stages: [
        {
          id: 's1',
          name: 'Arriving',
          gloss: null,
          sortOrder: 1,
          practices: [
            practice('a', 0, {
              contentType: 'written',
              durationSeconds: null,
              readingSeconds: 240,
            }),
            practice('b', 1, { durationSeconds: 660 }),
          ],
        },
        {
          id: 's2',
          name: 'Listening',
          gloss: null,
          sortOrder: 2,
          practices: [practice('c', 0, { durationSeconds: 960 })],
        },
        {
          id: 's3',
          name: 'Staying',
          gloss: null,
          sortOrder: 3,
          practices: [
            practice('d', 0, {
              contentType: 'written',
              durationSeconds: null,
              readingSeconds: 420,
            }),
          ],
        },
      ],
    } as unknown as CourseDashboardData;
    // 960 s to listen + 420 s to read = 23 min.
    expect(portalPathOf(boneDeep).minutesLeft).toBe(23);

    const unwritten = {
      ...boneDeep,
      stages: boneDeep.stages.map((stage) => ({
        ...stage,
        practices: stage.practices.map((p) =>
          p.contentId === 'd' ? { ...p, readingSeconds: null } : p
        ),
      })),
    } as unknown as CourseDashboardData;
    expect(portalPathOf(unwritten).minutesLeft).toBeNull();
  });

  // A stage pressed opens its practices (H kit/portal.js `stageRows`, `row`;
  // Codex-4mxee.10.6): each in order, with its place on the whole path, its
  // state, and its length (a film by its media, an article by reading time).
  test('each stage holds its practices in order, with state, place and length', () => {
    const path = portalPathOf(
      dashboard(['a'], { contentType: 'video', durationSeconds: 840 })
    );
    expect(
      path.stages.map((s) =>
        s.practices.map((p) => [p.n, p.contentId, p.state, p.contentType])
      )
    ).toEqual([
      [
        [0, 'a', 'done', 'written'],
        [1, 'b', 'next', 'audio'],
      ],
      [[2, 'c', 'later', 'video']],
    ]);
    expect(path.stages[1].practices[0]).toMatchObject({
      slug: 'c-slug',
      title: 'Practice c',
      seconds: 840,
    });
    // The dots are the practices' states, so they can never disagree.
    for (const stage of path.stages) {
      expect(stage.dots).toEqual(stage.practices.map((p) => p.state));
    }
  });

  test('a practice with no media length takes its reading time, else none', () => {
    const read = portalPathOf(
      dashboard([], { durationSeconds: null, readingSeconds: 300 })
    );
    expect(read.stages[1].practices[0].seconds).toBe(300);
    const none = portalPathOf(dashboard([], { durationSeconds: null }));
    expect(none.stages[1].practices[0].seconds).toBeNull();
  });

  test('walked to its end, there is no next practice', () => {
    const path = portalPathOf(dashboard(['a', 'b', 'c']));
    expect(path.next).toBeNull();
    expect(path.stages.every((s) => s.state === 'done')).toBe(true);
    expect(path.minutesLeft).toBe(0);
  });
});

describe('romanOf', () => {
  test('a numeral for any stage number, as H writes them', () => {
    expect([1, 2, 4, 9, 13, 40].map(romanOf)).toEqual([
      'I',
      'II',
      'IV',
      'IX',
      'XIII',
      'XL',
    ]);
  });
});
