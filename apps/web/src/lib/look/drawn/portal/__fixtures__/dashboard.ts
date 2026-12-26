/** A portal of four practices in three stages, with these of them done. */
import type { CourseDashboardData } from '$lib/journeys/types';

const practice = (
  contentId: string,
  contentType: 'video' | 'audio' | 'written',
  sortOrder: number
) => ({
  contentId,
  slug: contentId,
  title: `The ${contentId}`,
  contentType,
  durationSeconds: contentType === 'written' ? null : 1200,
  readingSeconds: contentType === 'written' ? 300 : null,
  thumbnailUrl: null,
  sortOrder,
});
const stage = (
  id: string,
  name: string,
  sortOrder: number,
  practices: ReturnType<typeof practice>[]
) => ({ id, name, gloss: `What ${name} is.`, sortOrder, practices });

export const dashboardWith = (...done: string[]): CourseDashboardData => ({
  course: {
    id: 'course',
    slug: 'bone-deep',
    title: 'Bone Deep',
    organizationSlug: 'space',
    lede: 'Slow work.',
  },
  enrollment: {
    courseId: 'course',
    enrolledAt: '2026-12-01T00:00:00Z',
    lastActivityAt: '2026-12-25T00:00:00Z',
    completedAt: null,
  },
  stages: [
    stage('s0', 'Arriving', 0, [
      practice('read', 'written', 0),
      practice('film', 'video', 1),
    ]),
    stage('s1', 'Listening', 1, [practice('sound', 'audio', 0)]),
    stage('s2', 'Staying', 2, [practice('last', 'written', 0)]),
  ],
  completions: done.map((contentId) => ({
    contentId,
    completedAt: '2026-12-10T00:00:00Z',
    source: 'manual' as const,
  })),
});
