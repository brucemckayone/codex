/**
 * The inside of a portal, once it is on screen: that is when somebody has
 * gone in, so that is when it says so. What it draws is the server test's.
 */
import { flushSync } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CourseDashboardData } from '$lib/journeys/types';
import { mount, unmount } from '$tests/utils/component-test-utils.svelte';

const nothing = vi.hoisted(() => () => ({ default: () => {} }));
vi.mock('./InsideWorld.svelte', nothing);
vi.mock('./InsideSide.svelte', nothing);
vi.mock('./InsideHome.svelte', nothing);
vi.mock('./InsidePractice.svelte', nothing);
vi.mock('$app/navigation', () => ({
  afterNavigate: () => {},
  goto: vi.fn(),
  replaceState: vi.fn(),
}));
vi.mock('$lib/remote/inside.remote', () => ({ readPracticeInside: vi.fn() }));
vi.mock('$lib/collections', () => ({
  loadCourseCompletionsFromServer: vi.fn(),
  markPracticeComplete: vi.fn(),
  progressCollection: {},
  useLiveQuery: () => ({ data: [] }),
}));
vi.mock('$lib/components/player/global-player.svelte', () => ({
  player: { started: false, paused: true, piece: null, time: 0, duration: 0 },
}));
vi.mock('$lib/portals/take-over', () => ({ takeOverPage: () => () => {} }));
const goIn = vi.hoisted(() => vi.fn(async () => null));
vi.mock('$lib/portals/inside/entry', () => ({ goIn }));

const { default: PortalInside } = await import('./PortalInside.svelte');

const DASHBOARD: CourseDashboardData = {
  course: {
    id: 'c1',
    slug: 'bone-deep',
    title: 'Bone Deep',
    organizationSlug: 'space',
    lede: null,
  },
  enrollment: {
    courseId: 'c1',
    enrolledAt: '2026-12-01T00:00:00Z',
    lastActivityAt: null,
    completedAt: null,
    needsEntry: true,
  },
  stages: [],
  completions: [],
};

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
});

describe('PortalInside, on screen', () => {
  it('says the person has gone in, once, for this portal and this space', () => {
    component = mount(PortalInside, {
      target: document.body,
      props: {
        course: { id: 'c1', slug: 'bone-deep', title: 'Bone Deep', lede: null },
        dashboard: DASHBOARD,
        view: { kind: 'home' },
        nextRead: null,
        viewRead: null,
        about: new Promise<never>(() => {}),
        now: '2026-12-16T12:00:00Z',
        orgId: 'o1',
        backHref: '/',
      },
    });
    flushSync();
    expect(goIn).toHaveBeenCalledTimes(1);
    expect(goIn).toHaveBeenCalledWith(DASHBOARD, 'o1');
  });
});
