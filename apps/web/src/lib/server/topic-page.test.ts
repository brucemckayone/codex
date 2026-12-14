/**
 * A topic's page's reads (Codex-4mxee.6.2): a visitor is sent to Explore
 * with the same topic; an unknown topic is a 404 (the app's error page,
 * never an empty page); a failed topics read is not a 404. Someone inside
 * gets the topic's pieces in the public list's pages, filtered to it.
 */
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';
import { loadTopicPage } from './topic-page';

vi.mock('$lib/observability', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const ORG = { id: '11111111-1111-4111-8111-111111111111', slug: 'org' };

/** A library row under way, filed under the given topics. */
function underWayRow(id: string, categorySlugs: string[]) {
  return {
    content: {
      id,
      title: id,
      slug: id,
      organizationSlug: ORG.slug,
      thumbnailUrl: null,
      contentType: 'audio',
      durationSeconds: 600,
      categorySlugs,
    },
    progress: {
      positionSeconds: 60,
      durationSeconds: 600,
      completed: false,
      percentComplete: 10,
      updatedAt: '2026-12-13T08:00:00.000Z',
      practiceCompletedAt: null,
      dismissedAt: null,
    },
    accessType: 'free',
    purchase: null,
  };
}

function fakeApi() {
  return {
    content: {
      getPublicContent: vi.fn(async () => ({
        items: [
          {
            id: 'p1',
            slug: 'p1',
            title: 'P1',
            contentType: 'video',
            mediaItem: {
              durationSeconds: 60,
              thumbnailUrl: null,
              hlsPreviewUrl: null,
            },
            categorySlugs: ['ritual'],
            creator: { id: 'ada', name: 'Ada' },
            isFree: true,
          },
        ],
        pagination: { total: 1 },
      })),
      getPublicCategories: vi.fn(async () => [
        {
          id: 't1',
          name: 'Ritual',
          slug: 'ritual',
          description: null,
          icon: null,
          sortOrder: 0,
          coverImageUrl: null,
          contentCount: 1,
        },
      ]),
    },
    access: {
      listPublishedJourneys: vi.fn(async () => [
        { pageId: 'j1', categorySlugs: ['ritual'] },
      ]),
      getUserLibrary: vi.fn(async (_params: URLSearchParams) => ({
        items: [
          underWayRow('here', ['ritual']),
          underWayRow('elsewhere', ['breath']),
        ],
        pagination: { total: 2 },
      })),
      listEnrolledJourneys: vi.fn(async () => [
        { pageId: 'j1', completedPractices: 1, totalPractices: 3 },
      ]),
    },
    org: {
      getPublicCreators: vi.fn(async () => ({
        items: [
          { id: 'ada', name: 'Ada Lin', username: 'ada', avatarUrl: null },
        ],
      })),
      getMyMembership: vi.fn(async () => ({ role: null, status: null })),
      isFollowing: vi.fn(async () => ({ following: true })),
    },
    account: { getPurchaseHistory: vi.fn(async () => ({ items: [] })) },
    subscription: { getCurrent: vi.fn(async () => null) },
    tiers: { list: vi.fn(async () => []) },
  };
}

const load = (api: ReturnType<typeof fakeApi>, slug: string, inside = true) =>
  loadTopicPage({ api: api as never, org: ORG, slug, inside });

async function outcome(run: () => Promise<unknown>) {
  try {
    await run();
    return null;
  } catch (error) {
    if (isRedirect(error)) return { redirect: error.location };
    if (isHttpError(error)) return { status: error.status };
    throw error;
  }
}

describe('a topic’s page', () => {
  it('sends a visitor to Explore with the same topic, and reads nothing', async () => {
    const api = fakeApi();
    expect(await outcome(() => load(api, 'ritual', false))).toEqual({
      redirect: '/explore?category=ritual',
    });
    expect(api.content.getPublicCategories).not.toHaveBeenCalled();
  });

  it('is a 404 for an unknown topic, and for a slug no topic can have', async () => {
    expect(await outcome(() => load(fakeApi(), 'no-such-topic'))).toEqual({
      status: 404,
    });
    expect(await outcome(() => load(fakeApi(), 'Sound & Vibration'))).toEqual({
      status: 404,
    });
  });

  it('is not a 404 when the topics could not be read', async () => {
    const api = fakeApi();
    api.content.getPublicCategories.mockRejectedValueOnce(new Error('down'));
    expect(await outcome(() => load(api, 'ritual'))).toEqual({ status: 503 });
  });

  it('reads the topic’s pieces filtered to it, its portals, its people and what opens the cards', async () => {
    const api = fakeApi();
    const data = await load(api, 'ritual');
    const [params] = api.content.getPublicContent.mock.calls[0] as unknown as [
      URLSearchParams,
    ];
    expect(Object.fromEntries(params.entries())).toMatchObject({
      orgId: ORG.id,
      category: 'ritual',
      page: '1',
    });
    expect(api.content.getPublicContent).toHaveBeenCalledTimes(1);
    expect(data.topic.slug).toBe('ritual');
    expect(data.read).toMatchObject({ ok: true, total: 1 });
    expect(data.portals).toHaveLength(1);
    expect(data.people[0]).toMatchObject({ id: 'ada', username: 'ada' });
    expect(data.access.ok).toBe(true);
  });

  // Prototype H's Carry on and "You are in it" (Codex-4mxee.6): two reads,
  // once each, never per piece or per portal.
  it('reads what is under way here and the portals you are in, once each', async () => {
    const api = fakeApi();
    const data = await load(api, 'ritual');
    expect(api.access.getUserLibrary).toHaveBeenCalledTimes(1);
    const [params] = api.access.getUserLibrary.mock.calls[0] as unknown as [
      URLSearchParams,
    ];
    expect(Object.fromEntries(params.entries())).toMatchObject({
      filter: 'in_progress',
      organizationId: ORG.id,
    });
    expect(
      data.underWay.ok && data.underWay.value.map((item) => item.id)
    ).toEqual(['here']);
    expect(api.access.listEnrolledJourneys).toHaveBeenCalledTimes(1);
    expect(data.yours).toMatchObject({ ok: true, value: [{ pageId: 'j1' }] });

    api.access.getUserLibrary.mockRejectedValueOnce(new Error('down'));
    api.access.listEnrolledJourneys.mockRejectedValueOnce(new Error('down'));
    const failed = await load(api, 'ritual');
    expect(failed.underWay).toEqual({ ok: false });
    expect(failed.yours).toEqual({ ok: false });
  });

  it('a failed list of its pieces is a failure, not an empty topic; the page still loads', async () => {
    const api = fakeApi();
    api.content.getPublicContent.mockRejectedValueOnce(new Error('down'));
    api.org.getPublicCreators.mockRejectedValueOnce(new Error('down'));
    const data = await load(api, 'ritual');
    expect(data.read).toEqual({ ok: false });
    expect(data.people).toEqual([]);
  });
});
