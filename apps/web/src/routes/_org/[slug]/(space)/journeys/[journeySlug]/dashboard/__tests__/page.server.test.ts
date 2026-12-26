/**
 * The inside of a portal's load (Codex-4mxee.11.1, 11.2): its gate, where it
 * opens, and what it streams.
 *
 * THE GATE. The dashboard read IS the gate: the worker answers null to anyone
 * it would not let in, so a refused visitor never receives progress. Only a
 * confident yes renders here; an answered no or no session goes to the sales
 * page. A read with no answer is a 503 that says so, never a price shown to
 * somebody who may have paid. A practice held back by a payment dispute keeps its notice on
 * the piece's own page (Codex-2hxff.60), as the old in-course player sent it.
 *
 * `@sveltejs/kit` is deliberately NOT mocked: the real `redirect()` and
 * `error()` THROW, so a load that reaches its `return` proves no redirect
 * fired. `$lib/utils/subdomain` is real too, so every address is the real one.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '$lib/api/errors';
import type {
  CourseDashboardData,
  JourneyCourseSummary,
} from '$lib/journeys/types';
import * as m from '$paraglide/messages';

const COURSE = {
  id: '00000000-0000-4000-8000-0000000000c0',
  slug: 'rootwork',
  title: 'Rootwork',
  organizationSlug: 'acme',
  lede: 'Down and back.',
} satisfies JourneyCourseSummary;

const practice = (
  id: string,
  contentType: 'video' | 'audio' | 'written',
  sortOrder: number,
  seconds: number
) => ({
  contentId: id,
  slug: `${id}-slug`,
  title: `Practice ${id}`,
  contentType,
  durationSeconds: contentType === 'written' ? null : seconds,
  readingSeconds: contentType === 'written' ? seconds : null,
  thumbnailUrl: null,
  sortOrder,
});

function dashboardWith(done: string[]): CourseDashboardData {
  return {
    course: COURSE,
    enrollment: {
      courseId: COURSE.id,
      enrolledAt: '2026-12-01T00:00:00Z',
      lastActivityAt: null,
      completedAt: null,
    },
    stages: [
      {
        id: 's1',
        name: 'Ground',
        gloss: null,
        sortOrder: 1,
        practices: [
          practice('p1', 'written', 0, 300),
          practice('p2', 'audio', 1, 600),
        ],
      },
      {
        id: 's2',
        name: 'Deep',
        gloss: null,
        sortOrder: 2,
        practices: [practice('p3', 'video', 0, 1000)],
      },
    ],
    completions: done.map((contentId) => ({
      contentId,
      completedAt: '2026-12-10T00:00:00Z',
      source: 'manual' as const,
    })),
  };
}

const partOf = (contentId: string, initialProgressSeconds = 0) => ({
  course: COURSE,
  stage: { id: 's1', name: 'Ground' },
  practice: {
    ...practice(contentId, contentId === 'p1' ? 'written' : 'audio', 0, 600),
    contentId,
  },
  streamingUrl: `https://r2.test/${contentId}.m3u8`,
  waveformUrl: null,
  bodyHtml: contentId === 'p1' ? '<p>Words</p>' : null,
  bodyUnavailable: false,
  initialProgressSeconds,
  playlist: [],
  completions: [],
});

const { readPlaceOrgMock, fetchInCoursePracticeMock, resolveCanViewMock, api } =
  vi.hoisted(() => ({
    readPlaceOrgMock: vi.fn(),
    fetchInCoursePracticeMock: vi.fn(),
    resolveCanViewMock: vi.fn(),
    api: {
      access: {
        courseBySlug: vi.fn(),
        courseDashboard: vi.fn(),
        courseEntry: vi.fn(),
        listEnrolledCourses: vi.fn(),
        listPublishedJourneys: vi.fn(),
      },
    },
  }));

vi.mock('$lib/server/org-place', () => ({ readPlaceOrg: readPlaceOrgMock }));
vi.mock('$lib/server/journeys/round-d-seam', () => ({
  fetchInCoursePractice: fetchInCoursePracticeMock,
  resolveCanView: resolveCanViewMock,
}));

type LoadInput = Parameters<typeof import('../+page.server').load>[0];
type LoadData = Extract<
  Awaited<ReturnType<typeof import('../+page.server').load>>,
  object
>;

function makeEvent(query = '', user: { id: string } | null = { id: 'user-1' }) {
  const setHeaders = vi.fn();
  const parent = vi.fn();
  readPlaceOrgMock.mockResolvedValue({
    api,
    org: { id: 'org-1', slug: 'acme' },
    user,
  });
  const event = {
    params: { slug: 'acme', journeySlug: 'rootwork' },
    url: new URL(`http://acme.lvh.me:3000/journeys/rootwork/dashboard${query}`),
    setHeaders,
    parent,
    depends: vi.fn(),
    platform: {},
    cookies: {},
    locals: user ? { user } : {},
  } as unknown as LoadInput;
  return { event, setHeaders, parent };
}

const SALES_URL = '/journeys/rootwork';

describe('the inside of a portal: its load', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.access.courseBySlug.mockResolvedValue(COURSE);
    api.access.courseDashboard.mockResolvedValue(dashboardWith(['p1']));
    api.access.courseEntry.mockResolvedValue({
      canEnter: false,
      disputeHold: null,
    });
    api.access.listEnrolledCourses.mockResolvedValue([]);
    api.access.listPublishedJourneys.mockResolvedValue([]);
    fetchInCoursePracticeMock.mockImplementation(
      async (_ctx: unknown, _u: string, _c: string, slug: string) =>
        partOf(slug.replace('-slug', ''))
    );
    resolveCanViewMock.mockResolvedValue(true);
  });

  describe('the gate', () => {
    it('renders for a member the dashboard read lets in, read without parent(), and stores nothing', async () => {
      const { load } = await import('../+page.server');
      const { event, setHeaders, parent } = makeEvent();
      const data = (await load(event)) as LoadData;
      expect(data.dashboard.completions).toHaveLength(1);
      expect(readPlaceOrgMock).toHaveBeenCalledWith(event);
      expect(parent).not.toHaveBeenCalled();
      expect(setHeaders).toHaveBeenCalledWith({
        'Cache-Control': 'private, no-store',
      });
      // The dashboard read is the gate: no separate can-enter call.
      expect(api.access.courseEntry).not.toHaveBeenCalled();
    });

    it('sends someone signed out to the sales page, reading no progress', async () => {
      const { load } = await import('../+page.server');
      await expect(load(makeEvent('', null).event)).rejects.toMatchObject({
        status: 303,
        location: SALES_URL,
      });
      expect(api.access.courseDashboard).not.toHaveBeenCalled();
    });

    it('sends someone the worker refuses (no dashboard) to the sales page', async () => {
      api.access.courseDashboard.mockResolvedValueOnce(null);
      const { load } = await import('../+page.server');
      await expect(load(makeEvent().event)).rejects.toMatchObject({
        status: 303,
        location: SALES_URL,
      });
    });

    it.each([
      401, 403, 404,
    ])('takes a %i from the worker for a no: the sales page', async (status) => {
      api.access.courseDashboard.mockRejectedValueOnce(
        new ApiError(status, 'no')
      );
      const { load } = await import('../+page.server');
      await expect(load(makeEvent().event)).rejects.toMatchObject({
        status: 303,
        location: SALES_URL,
      });
    });

    it.each([
      ['the network', new Error('fetch failed')],
      ['a 500', new ApiError(500, 'down')],
      ['a timeout', new ApiError(408, 'slow')],
      ['a rate limit', new ApiError(429, 'busy')],
      ['a request of ours it could not read', new ApiError(400, 'bad')],
    ])('says it could not be opened when the read fails by %s, never the sales page', async (_how, failure) => {
      api.access.courseDashboard.mockRejectedValueOnce(failure);
      const { load } = await import('../+page.server');
      const { event, setHeaders } = makeEvent();
      await expect(load(event)).rejects.toMatchObject({
        status: 503,
        body: { message: m.portal_not_opened() },
      });
      expect(setHeaders).toHaveBeenCalledWith({
        'Cache-Control': 'private, no-store',
      });
    });

    it('404s when no portal has the slug', async () => {
      api.access.courseBySlug.mockResolvedValueOnce(null);
      const { load } = await import('../+page.server');
      await expect(load(makeEvent().event)).rejects.toMatchObject({
        status: 404,
      });
    });

    it('sends a practice held back by a payment dispute to its own page, with its notice', async () => {
      api.access.courseDashboard.mockResolvedValueOnce(null);
      api.access.courseEntry.mockResolvedValueOnce({
        canEnter: false,
        disputeHold: 'purchase_dispute',
      });
      const { load } = await import('../+page.server');
      await expect(
        load(makeEvent('?at=ground-breath').event)
      ).rejects.toMatchObject({
        status: 303,
        location: '/content/ground-breath',
      });
    });

    it('says so when that hold could not be read, rather than offer a price', async () => {
      api.access.courseDashboard.mockResolvedValueOnce(null);
      api.access.courseEntry.mockRejectedValueOnce(new Error('fetch failed'));
      const { load } = await import('../+page.server');
      await expect(
        load(makeEvent('?at=ground-breath').event)
      ).rejects.toMatchObject({ status: 503 });
    });
  });

  describe('where it opens (11.2)', () => {
    it('on your next practice once you have begun', async () => {
      const { load } = await import('../+page.server');
      const data = (await load(makeEvent().event)) as LoadData;
      expect(data.view).toEqual({ kind: 'practice', n: 1 });
      // The next's part is streamed; it is the one on screen, so no second read.
      expect(data.viewRead).toBeNull();
      await expect(data.nextRead).resolves.toMatchObject({
        ok: true,
        value: { contentId: 'p2' },
      });
    });

    it('on the home just bought, with nothing done and the first not begun', async () => {
      api.access.courseDashboard.mockResolvedValueOnce(dashboardWith([]));
      const { load } = await import('../+page.server');
      const data = (await load(makeEvent().event)) as LoadData;
      expect(data.view).toEqual({ kind: 'home' });
    });

    it('partway through the very first practice, there', async () => {
      api.access.courseDashboard.mockResolvedValueOnce(
        // The first practice is a recording here, 600 s, 240 s in: 40%.
        {
          ...dashboardWith([]),
          stages: [
            {
              id: 's1',
              name: 'Ground',
              gloss: null,
              sortOrder: 1,
              practices: [practice('p2', 'audio', 0, 600)],
            },
          ],
        }
      );
      fetchInCoursePracticeMock.mockResolvedValueOnce(partOf('p2', 240));
      const { load } = await import('../+page.server');
      const data = (await load(makeEvent().event)) as LoadData;
      expect(data.view).toEqual({ kind: 'practice', n: 0 });
    });

    it('on the home with every stage walked', async () => {
      api.access.courseDashboard.mockResolvedValueOnce(
        dashboardWith(['p1', 'p2', 'p3'])
      );
      const { load } = await import('../+page.server');
      const data = (await load(makeEvent().event)) as LoadData;
      expect(data.view).toEqual({ kind: 'home' });
      expect(data.nextRead).toBeNull();
    });

    it('where its address says: the home, a practice, and a stranger’s practice is the home', async () => {
      const { load } = await import('../+page.server');
      expect(
        ((await load(makeEvent('?at=home').event)) as LoadData).view
      ).toEqual({ kind: 'home' });
      const later = (await load(makeEvent('?at=p3-slug').event)) as LoadData;
      expect(later.view).toEqual({ kind: 'practice', n: 2 });
      await expect(later.viewRead).resolves.toMatchObject({
        ok: true,
        value: { contentId: 'p3' },
      });
      expect(
        ((await load(makeEvent('?at=not-on-this-path').event)) as LoadData).view
      ).toEqual({ kind: 'home' });
    });
  });

  describe('what it streams', () => {
    it('a practice whose read fails answers ok:false and never rejects', async () => {
      fetchInCoursePracticeMock.mockRejectedValueOnce(new Error('timeout'));
      const { load } = await import('../+page.server');
      const data = (await load(makeEvent().event)) as LoadData;
      await expect(data.nextRead).resolves.toEqual({ ok: false });
    });

    it('withholds the stream when its own view check says no, and keeps the page', async () => {
      resolveCanViewMock.mockResolvedValueOnce(false);
      const { load } = await import('../+page.server');
      const data = (await load(makeEvent().event)) as LoadData;
      await expect(data.nextRead).resolves.toMatchObject({
        ok: true,
        value: { streamingUrl: null },
      });
    });

    it('who guides it, its cover and world, what opens it, and your other portals', async () => {
      api.access.listEnrolledCourses.mockResolvedValueOnce([
        {
          course: {
            id: COURSE.id,
            slug: 'rootwork',
            title: 'Rootwork',
            guideName: 'Ada',
            coverImageUrl: 'https://cdn.test/c.jpg',
          },
          enrollmentSource: 'first_access',
          progress: { done: 1, total: 3, status: 'in-progress' },
        },
        {
          course: {
            id: 'other',
            slug: 'salt',
            title: 'Salt',
            guideName: null,
            coverImageUrl: null,
          },
          enrollmentSource: 'course_purchase',
          progress: { done: 0, total: 4, status: 'not-started' },
        },
      ]);
      api.access.listPublishedJourneys.mockResolvedValueOnce([
        {
          courseId: COURSE.id,
          world: 'night',
          coverImageUrl: null,
          includedInTierIds: ['tier-1'],
        },
      ]);
      const { load } = await import('../+page.server');
      const data = (await load(makeEvent().event)) as LoadData;
      await expect(data.about).resolves.toEqual({
        ok: true,
        value: {
          guide: 'Ada',
          cover: 'https://cdn.test/c.jpg',
          engraving: null,
          kicker: null,
          world: 'night',
          byMembership: true,
          others: [
            {
              slug: 'salt',
              title: 'Salt',
              done: 0,
              total: 4,
              status: 'not-started',
            },
          ],
        },
      });
    });

    it('a portal bought outright is not opened by the membership, even when a tier includes it', async () => {
      api.access.listEnrolledCourses.mockResolvedValueOnce([
        {
          course: {
            id: COURSE.id,
            slug: 'rootwork',
            title: 'Rootwork',
            guideName: null,
            coverImageUrl: null,
          },
          enrollmentSource: 'course_purchase',
          progress: { done: 1, total: 3, status: 'in-progress' },
        },
      ]);
      api.access.listPublishedJourneys.mockResolvedValueOnce([
        {
          courseId: COURSE.id,
          world: null,
          coverImageUrl: null,
          includedInTierIds: ['tier-1'],
        },
      ]);
      const { load } = await import('../+page.server');
      const data = (await load(makeEvent().event)) as LoadData;
      await expect(data.about).resolves.toMatchObject({
        ok: true,
        value: { byMembership: false },
      });
    });

    it('both of those reads failing keeps the box: ok:false', async () => {
      api.access.listEnrolledCourses.mockRejectedValueOnce(new Error('down'));
      api.access.listPublishedJourneys.mockRejectedValueOnce(new Error('down'));
      const { load } = await import('../+page.server');
      const data = (await load(makeEvent().event)) as LoadData;
      await expect(data.about).resolves.toEqual({ ok: false });
    });
  });
});
