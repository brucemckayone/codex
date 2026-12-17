// @vitest-environment node
/**
 * Every place under the org layout reads its org and `inside` from the
 * request, never `parent()` (Codex-4mxee.10.8).
 *
 * In a data request, `parent()` makes SvelteKit run the org layout the client
 * did not ask for, and throw its answer away: six worker calls on every move
 * between places (`$lib/server/org-place`). This census calls each place's
 * load with the org's public info answering and fails if any of them asks
 * `parent()`, or forgets the `app:auth` dependency that `parent()` used to
 * give it. A new place that brings `parent()` back fails here.
 *
 * Watch, Listen, Read and Browse are not here: since part 10.9 they have no
 * server load at all (`local-first-places.test.ts` holds them to that).
 */
import { isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ORG = { id: 'org-1', slug: 'bruce-studio', name: 'Bruce', logoUrl: null };

const fake = vi.hoisted(() => ({
  getPublicInfo: vi.fn(),
  isFollowing: vi.fn(),
  getMyMembership: vi.fn(),
  getUserLibrary: vi.fn(),
  getPurchaseHistory: vi.fn(),
  listMyCourseSubscriptions: vi.fn(),
  listEnrolledCourses: vi.fn(),
  place: vi.fn(),
}));

vi.mock('$lib/observability', () => ({ logger: { warn: vi.fn() } }));
vi.mock('$lib/server/api', () => ({
  createServerApi: () => ({
    org: {
      getPublicInfo: fake.getPublicInfo,
      isFollowing: fake.isFollowing,
      getMyMembership: fake.getMyMembership,
    },
    // The gate's bought and portal-plan signals (Codex-4mxee.14).
    account: { getPurchaseHistory: fake.getPurchaseHistory },
    subscription: { listMyCourseSubscriptions: fake.listMyCourseSubscriptions },
    access: {
      getUserLibrary: fake.getUserLibrary,
      listEnrolledCourses: fake.listEnrolledCourses,
    },
  }),
}));
vi.mock('$lib/server/cache', () => ({
  CACHE_HEADERS: { PRIVATE: {}, FRESH: {} },
}));
// Each place's own reads are not under test: only how it learns its org.
vi.mock('$lib/server/for-you', () => ({ loadForYou: fake.place }));
vi.mock('$lib/server/kind-view', () => ({
  readTopics: vi.fn(async () => ({ ok: true, value: [] })),
}));
vi.mock('$lib/server/topic-page', () => ({ loadTopicPage: fake.place }));
vi.mock('$lib/server/portals-page', () => ({ loadPortalsPage: fake.place }));
vi.mock('$lib/server/new-since-page', () => ({ loadNewSincePage: fake.place }));
vi.mock('$lib/server/you-page', () => ({ loadYouPage: fake.place }));
vi.mock('$lib/server/membership-page', () => ({
  loadMembershipPage: fake.place,
}));
vi.mock('$lib/server/org-app-icon', () => ({
  readOrgAppIcon: vi.fn(async () => null),
}));
// The visitor landing's reads (For you's other branch; never reached here).
for (const remote of [
  'categories',
  'content',
  'journeys',
  'library',
  'org',
  'subscription',
]) {
  vi.doMock(`$lib/remote/${remote}.remote`, () => ({}));
}

const PLACES: Array<[string, () => Promise<{ load: unknown }>]> = [
  ['For you', () => import('../+page.server')],
  ['a topic', () => import('../topics/[topicSlug]/+page.server')],
  ['Portals', () => import('../portals/+page.server')],
  ['Your library', () => import('../library/+page.server')],
  ['You', () => import('../you/+page.server')],
  ['Your membership', () => import('../membership/+page.server')],
  ['New since', () => import('../new/+page.server')],
];

function moveEvent() {
  return {
    params: { slug: ORG.slug, kind: 'watch', topicSlug: 'healing' },
    locals: { user: { id: 'user-1' } },
    platform: { env: {} },
    cookies: { get: vi.fn(), set: vi.fn() },
    url: new URL('http://bruce-studio.lvh.me:3000/'),
    setHeaders: vi.fn(),
    fetch: vi.fn(),
    depends: vi.fn(),
    parent: vi.fn(async () => ({ org: ORG, inside: true, user: null })),
  };
}

async function run(load: unknown, event: ReturnType<typeof moveEvent>) {
  try {
    await (load as (e: unknown) => Promise<unknown>)(event);
  } catch (err) {
    // A place may answer with a redirect (a visitor's For you, say).
    if (!isRedirect(err)) throw err;
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  fake.getPublicInfo.mockResolvedValue(ORG);
  fake.isFollowing.mockResolvedValue({ following: true });
  fake.getMyMembership.mockResolvedValue({ role: null, status: null });
  fake.getUserLibrary.mockResolvedValue({
    items: [],
    pagination: { total: 0 },
  });
  fake.getPurchaseHistory.mockResolvedValue({
    items: [],
    pagination: { total: 0 },
  });
  fake.listMyCourseSubscriptions.mockResolvedValue({
    items: [],
    pagination: { total: 0 },
  });
  fake.listEnrolledCourses.mockResolvedValue([]);
  fake.place.mockResolvedValue({ place: { ok: true, value: {} } });
});

describe('every place reads its org from the request', () => {
  it.each(
    PLACES
  )('%s never asks parent() when the org answers', async (_, place) => {
    const { load } = await place();
    const event = moveEvent();

    await run(load, event);

    expect(event.parent).not.toHaveBeenCalled();
    expect(fake.getPublicInfo).toHaveBeenCalledWith(ORG.slug);
  });

  it.each(
    PLACES
  )('%s re-reads who you are on a sign-in or sign-out (app:auth)', async (_, place) => {
    const { load } = await place();
    const event = moveEvent();

    await run(load, event);

    expect(event.depends).toHaveBeenCalledWith('app:auth');
  });

  it.each(
    PLACES
  )('%s leaves an org the request cannot answer to the layout', async (_, place) => {
    const { load } = await place();
    const event = moveEvent();
    fake.getPublicInfo.mockRejectedValue(new Error('timed out'));

    await run(load, event);

    expect(event.parent).toHaveBeenCalledTimes(1);
  });
});
