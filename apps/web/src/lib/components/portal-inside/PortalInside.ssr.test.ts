// @vitest-environment node

/**
 * The inside of a portal as the server renders it (Codex-4mxee.11.1): the
 * first paint holds the page, never a blank one waiting on the browser (the
 * old dashboard was `ssr = false`, blank for two seconds). The practice's
 * title, the path with its two-part progress, and the rows as links that
 * keep one address each.
 */
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import type { CourseDashboardData } from '$lib/journeys/types';
import type { InsideView } from '$lib/portals/inside/model';

vi.mock('$app/environment', () => ({ browser: false, dev: true }));
vi.mock('$app/navigation', () => ({
  afterNavigate: () => {},
  goto: vi.fn(),
  replaceState: vi.fn(),
}));
vi.mock('$lib/remote/inside.remote', () => ({ readPracticeInside: vi.fn() }));
// On the server the progress store is its SSR rows (none): what is done is
// the load's completions.
vi.mock('$lib/collections', () => ({
  loadCourseCompletionsFromServer: vi.fn(),
  markPracticeComplete: vi.fn(),
  progressCollection: {},
  useLiveQuery: () => ({ data: [] }),
}));
// No one is playing on the server (the one player is the browser's).
vi.mock('$lib/components/player/global-player.svelte', () => ({
  player: { started: false, paused: true, piece: null, time: 0, duration: 0 },
  hasPlayerHost: () => false,
}));
// The membership's pay line is lane 10.7's, and needs its remote reads.
vi.mock('$lib/components/membership/PayLine.svelte', () => ({
  default: () => {},
}));
vi.mock('$lib/observability', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
vi.mock('$lib/components/player/load-core', () => ({
  preloadPlayerOnIntent: () => {},
}));
vi.mock('$lib/components/VideoPlayer/hls', () => ({
  createHlsPlayer: vi.fn(async () => ({ hls: null, cleanup: vi.fn() })),
}));

const { default: PortalInside } = await import('./PortalInside.svelte');
const { pieceHold } = await import('$lib/piece/piece-hold.svelte');

const practice = (
  id: string,
  title: string,
  contentType: 'video' | 'audio' | 'written',
  sortOrder: number
) => ({
  contentId: id,
  slug: id,
  title,
  contentType,
  durationSeconds: contentType === 'written' ? null : 600,
  readingSeconds: contentType === 'written' ? 300 : null,
  thumbnailUrl: null,
  sortOrder,
});

const DASHBOARD: CourseDashboardData = {
  course: {
    id: 'c1',
    slug: 'bone-deep',
    title: 'Bone Deep',
    organizationSlug: 'obb',
    lede: 'Down and back.',
  },
  enrollment: {
    courseId: 'c1',
    enrolledAt: '2026-12-01T00:00:00Z',
    lastActivityAt: '2026-12-16T10:00:00Z',
    completedAt: null,
  },
  stages: [
    {
      id: 's1',
      name: 'Arriving',
      gloss: 'Settling in.',
      sortOrder: 1,
      practices: [
        practice('vibration', 'Vibration', 'written', 0),
        practice('tuning-fork', 'Tuning fork', 'audio', 1),
      ],
    },
    {
      id: 's2',
      name: 'Listening',
      gloss: 'What the tissue says.',
      sortOrder: 2,
      practices: [practice('ocean-breath', 'Ocean breath', 'audio', 0)],
    },
  ],
  completions: [
    {
      contentId: 'vibration',
      completedAt: '2026-12-10T00:00:00Z',
      source: 'manual',
    },
    {
      contentId: 'tuning-fork',
      completedAt: '2026-12-11T00:00:00Z',
      source: 'auto',
    },
  ],
};

function paint(view: InsideView): string {
  const pending = new Promise<never>(() => {});
  const { body } = render(PortalInside, {
    props: {
      course: {
        id: 'c1',
        slug: 'bone-deep',
        title: 'Bone Deep',
        lede: 'Down and back.',
      },
      dashboard: DASHBOARD,
      view,
      nextRead: pending,
      viewRead: null,
      about: pending,
      now: '2026-12-16T12:00:00Z',
      orgId: 'o1',
      backHref: '/',
    },
  });
  return body;
}

describe('PortalInside, server-rendered', () => {
  it('paints your next practice with its title, the path and the progress in the first HTML', () => {
    const html = paint({ kind: 'practice', n: 2 });
    expect(html).toMatch(/<h1[^>]*id="insTitle"[^>]*>Ocean breath<\/h1>/);
    expect(html).toContain('data-view="practice"');
    // The path: the portal's home, then each stage, its rows as links.
    expect(html).toContain('href="/journeys/bone-deep/dashboard?at=home"');
    expect(html).toContain('href="/journeys/bone-deep/dashboard?at=vibration"');
    expect(html).toContain(
      'href="/journeys/bone-deep/dashboard?at=ocean-breath"'
    );
    expect(html).toMatch(/2 of 3 practices/);
    // Mark as done is on your next practice.
    expect(html).toContain('data-ins="done:2"');
  });

  it('a practice already walked offers no Mark as done', () => {
    const html = paint({ kind: 'practice', n: 0 });
    expect(html).toMatch(/id="insTitle"[^>]*>Vibration</);
    expect(html).not.toContain('data-ins="done:');
  });

  it('paints the portal’s home with its way on to your next', () => {
    const html = paint({ kind: 'home' });
    expect(html).toContain('data-view="home"');
    expect(html).toContain(
      'href="/journeys/bone-deep/dashboard?at=ocean-breath"'
    );
  });

  it('starts on the colours of the card it was opened from, held at the press, until its world paints its own (step 5)', () => {
    const ground = {
      bg: 'rgb(29, 31, 23)',
      g1: 'rgb(2, 91, 69)',
      g2: 'rgb(129, 60, 31)',
    };
    const held = {
      page: 'inside',
      title: 'Bone Deep',
      done: 2,
      total: 3,
      home: false,
      at: 0,
    } as const;
    try {
      pieceHold.current = {
        ...held,
        href: '/journeys/bone-deep/dashboard',
        ground,
      };
      expect(paint({ kind: 'home' })).toContain(
        '<div class="ins-in" data-org-brand="" style="--pp-bg:rgb(29, 31, 23);--pp-g1:rgb(2, 91, 69);--pp-g2:rgb(129, 60, 31)">'
      );
      // Another portal's press, or a press that held no world: its own dark ground.
      pieceHold.current = {
        ...held,
        href: '/journeys/tending-the-grief/dashboard',
        ground,
      };
      expect(paint({ kind: 'home' })).toMatch(
        /<div class="ins-in" data-org-brand="">/
      );
      pieceHold.current = {
        ...held,
        href: '/journeys/bone-deep/dashboard?at=home',
      };
      expect(paint({ kind: 'home' })).toMatch(
        /<div class="ins-in" data-org-brand="">/
      );
    } finally {
      pieceHold.current = null;
    }
  });
});
