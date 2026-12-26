/**
 * Org layout server load — unknown-slug cost + version-read budget.
 *
 * Codex-kgrdp.20 / Codex-kgrdp.6. The wildcard subdomain route is open-ended by
 * design, so an unknown slug is normal traffic, and under a subdomain scan it is
 * MOST of it. These tests pin the three properties that make a miss cheap:
 *
 *  1. A definitive 404 from the public endpoint does NOT run the authenticated
 *     fallback — both resolve through the same auth-independent `getBySlug`, so
 *     the retry could only ever produce the same 404 one Neon query later.
 *  2. Any OTHER failure still runs the fallback, so a signed-in visitor whose
 *     public read broke keeps working.
 *  3. Repeat probes of a slug already known to 404 issue no subrequests and no
 *     KV operations at all.
 *
 * Plus the version-read budget: the `org:config:{orgId}` key was read on every
 * load and written by nothing, so it is gone.
 */

import { isHttpError } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '$lib/api/errors';
import { orgVersionKeys } from '$lib/server/org-sets';

// ─── Mocks ──────────────────────────────────────────────────────────────────
// `$lib/server/api` is mocked globally in src/tests/mocks.ts with an `org` that
// only carries getPublicBranding; this file-level mock replaces it so the two
// slug resolvers can be driven independently.
const {
  getPublicInfoMock,
  getBySlugMock,
  tiersListMock,
  isFollowingMock,
  getMyMembershipMock,
  getUserLibraryMock,
  getPurchaseHistoryMock,
  listMyCourseSubscriptionsMock,
  listEnrolledCoursesMock,
  listEnrolledJourneysMock,
  listPublishedJourneysMock,
  getPublicContentMock,
  getPublicCategoriesMock,
} = vi.hoisted(() => ({
  getPublicInfoMock: vi.fn(),
  getBySlugMock: vi.fn(),
  tiersListMock: vi.fn(),
  // The frame's reads (Codex-4mxee.4.2): the inside gate and the sidebar's portals.
  isFollowingMock: vi.fn(),
  getMyMembershipMock: vi.fn(),
  getUserLibraryMock: vi.fn(),
  // The gate's bought and portal-plan signals (Codex-4mxee.14).
  getPurchaseHistoryMock: vi.fn(),
  listMyCourseSubscriptionsMock: vi.fn(),
  listEnrolledCoursesMock: vi.fn(),
  // For you's portals, whose paths have the stages the drawn panel's rings show.
  listEnrolledJourneysMock: vi.fn(),
  // The catalogue's portals (Codex-4mxee.10.10): one read, counts and rows.
  listPublishedJourneysMock: vi.fn(),
  // The org's sets (Codex-4mxee.10.9): the catalogue's lists.
  getPublicContentMock: vi.fn(),
  getPublicCategoriesMock: vi.fn(),
}));

vi.mock('$lib/server/api', () => ({
  createServerApi: () => ({
    org: {
      getPublicInfo: getPublicInfoMock,
      getBySlug: getBySlugMock,
      isFollowing: isFollowingMock,
      getMyMembership: getMyMembershipMock,
    },
    tiers: { list: tiersListMock },
    account: { getPurchaseHistory: getPurchaseHistoryMock },
    subscription: {
      listMyCourseSubscriptions: listMyCourseSubscriptionsMock,
      getCurrent: async () => null,
    },
    access: {
      listPiecesOpenedByPortals: async () => [],
      getUserLibrary: getUserLibraryMock,
      listEnrolledCourses: listEnrolledCoursesMock,
      listEnrolledJourneys: listEnrolledJourneysMock,
      listPublishedJourneys: listPublishedJourneysMock,
    },
    content: {
      getPublicContent: getPublicContentMock,
      getPublicCategories: getPublicCategoriesMock,
    },
  }),
}));

const { loggerMock } = vi.hoisted(() => ({
  loggerMock: {
    startTimer: vi.fn(() => ({ end: vi.fn(() => 0) })),
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('$lib/observability', () => ({ logger: loggerMock }));

// ─── Fixtures ─────────────────────────────────────────────────────────────
const ORG_ID = 'org-1';
const ORG_SLUG = 'bruce-studio';
const MISSING_SLUG = 'does-not-exist';

const publicOrg = () => ({
  id: ORG_ID,
  slug: ORG_SLUG,
  name: 'Bruce Studio',
  enableSubscriptions: true,
});

/**
 * What the org worker actually returns for a slug with no row: `procedure()`
 * maps `NotFoundError` through `mapErrorToResponse` to
 * `{ error: { code: 'NOT_FOUND', … } }`, which `$lib/server/api` reads into
 * `ApiError.code`. The code matters — see `bareNotFound`.
 */
const orgNotFound = () =>
  new ApiError(404, 'Organization not found', 'NOT_FOUND');

/**
 * A 404 with no envelope: Hono's default route-miss reply is plain text, so the
 * JSON parse fails and `code` comes back undefined. That is a MISSING ROUTE,
 * not a missing org, and must never be read as "this slug does not exist".
 */
const bareNotFound = () => new ApiError(404, 'API Error');

/**
 * A KV stub, not a mocked VersionedCache — the assertion under test is WHICH
 * version keys get read, and mocking the cache would hide the key builders that
 * decide them.
 */
function makeKv() {
  return {
    // Typed with the parameters KV actually takes: `mock.calls` is otherwise
    // `[]` and reading the key out of a call is a tuple out-of-range error.
    get: vi.fn<(key: string, type?: string) => Promise<null>>(async () => null),
    put: vi.fn<
      (key: string, value: string, options?: unknown) => Promise<void>
    >(async () => undefined),
    delete: vi.fn<(key: string) => Promise<void>>(async () => undefined),
  };
}

type LoadInput = Parameters<typeof import('../+layout.server').load>[0];

function baseInput(
  overrides: {
    slug?: string;
    userId?: string | null;
    kv?: ReturnType<typeof makeKv> | null;
    routeId?: string;
  } = {}
): LoadInput {
  const {
    slug = ORG_SLUG,
    userId = null,
    kv = makeKv(),
    routeId = '/_org/[slug]/(space)',
  } = overrides;
  return {
    params: { slug },
    locals: { user: userId ? { id: userId } : null },
    platform: kv ? { env: { CACHE_KV: kv } } : { env: {} },
    cookies: { get: vi.fn() },
    depends: vi.fn(),
    // The load reads its route untracked (Codex-4mxee.10.8): Kit's `untrack`
    // runs the function and returns its value.
    route: { id: routeId },
    untrack: <T>(fn: () => T): T => fn(),
  } as unknown as LoadInput;
}

async function runLoad(input: LoadInput) {
  const { load } = await import('../+layout.server');
  const result = await load(input);
  // The generated load signature includes `void`; narrow it here so each
  // assertion can read the payload without a cast, and fail loudly rather
  // than silently passing on an empty result.
  if (!result) throw new Error('load returned no data');
  return result;
}

/** Run the load expecting it to bail, and return the thrown value. */
async function expectThrown(input: LoadInput): Promise<unknown> {
  try {
    await runLoad(input);
  } catch (err) {
    return err;
  }
  throw new Error('load resolved but a 404 was expected');
}

/** Version keys VersionedCache asked KV for, unwrapped from `cache:version:`. */
function versionIdsRead(kv: ReturnType<typeof makeKv>): string[] {
  return kv.get.mock.calls
    .map(([key]) => key as string)
    .filter((key) => key.startsWith('cache:version:'))
    .map((key) => key.slice('cache:version:'.length));
}

beforeEach(async () => {
  vi.clearAllMocks();
  vi.useRealTimers();
  const { _resetMissingOrgSlugCache } = await import('../+layout.server');
  _resetMissingOrgSlugCache();
  tiersListMock.mockResolvedValue([]);
  isFollowingMock.mockResolvedValue({ following: false });
  getMyMembershipMock.mockResolvedValue({
    role: null,
    status: null,
    joinedAt: null,
  });
  getUserLibraryMock.mockResolvedValue({
    items: [],
    pagination: { page: 1, limit: 1, total: 0, totalPages: 0 },
  });
  getPurchaseHistoryMock.mockResolvedValue({
    items: [],
    pagination: { page: 1, limit: 1, total: 0, totalPages: 0 },
  });
  listMyCourseSubscriptionsMock.mockResolvedValue({
    items: [],
    pagination: { page: 1, limit: 1, total: 0, totalPages: 0 },
  });
  listEnrolledCoursesMock.mockResolvedValue([]);
  getPublicContentMock.mockResolvedValue({
    items: [],
    pagination: { page: 1, limit: 50, total: 0, totalPages: 0 },
  });
  getPublicCategoriesMock.mockResolvedValue([]);
});

// ─── (a) 404 vs failure ─────────────────────────────────────────────────────
describe('org layout load — definitive 404 vs failed call', () => {
  it('does NOT run the auth fallback when the public endpoint returned 404', async () => {
    getPublicInfoMock.mockRejectedValue(orgNotFound());

    const thrown = await expectThrown(baseInput({ slug: MISSING_SLUG }));

    expect(isHttpError(thrown, 404)).toBe(true);
    expect(getPublicInfoMock).toHaveBeenCalledTimes(1);
    expect(getBySlugMock).not.toHaveBeenCalled();
  });

  it('logs a definitive 404 at info, not error — a scan is not a platform fault', async () => {
    getPublicInfoMock.mockRejectedValue(orgNotFound());

    await expectThrown(baseInput({ slug: MISSING_SLUG }));

    expect(loggerMock.error).not.toHaveBeenCalled();
    expect(loggerMock.info).toHaveBeenCalledWith(
      expect.stringContaining('does not resolve'),
      expect.objectContaining({ slug: MISSING_SLUG })
    );
  });

  it.each([
    ['a 500 from the public endpoint', new ApiError(500, 'boom')],
    ['a 408 timeout', new ApiError(408, 'timed out', 'REQUEST_TIMEOUT')],
    ['a 429 rate limit', new ApiError(429, 'slow down')],
    ['a transport error carrying no status', new TypeError('fetch failed')],
    // A 404 that carries no NOT_FOUND code is a missing ROUTE (deploy skew or
    // an edge 404), so the fallback must still run — fail safe, not fail cheap.
    ['a bare 404 with no error envelope', bareNotFound()],
  ])('still runs the auth fallback after %s, and serves the org it finds', async (_label, failure) => {
    getPublicInfoMock.mockRejectedValue(failure);
    getBySlugMock.mockResolvedValue({
      id: ORG_ID,
      slug: ORG_SLUG,
      name: 'Bruce Studio',
    });

    const result = await runLoad(baseInput());

    expect(getBySlugMock).toHaveBeenCalledWith(ORG_SLUG);
    expect(result?.org?.id).toBe(ORG_ID);
  });

  it('still runs the auth fallback when the public endpoint resolves a malformed body', async () => {
    // Not a failure and not a 404 — an unexpected shape. Unchanged behaviour.
    getPublicInfoMock.mockResolvedValue({ unexpected: true });
    getBySlugMock.mockResolvedValue({ id: ORG_ID, slug: ORG_SLUG, name: 'x' });

    const result = await runLoad(baseInput());

    expect(getBySlugMock).toHaveBeenCalledTimes(1);
    expect(result?.org?.id).toBe(ORG_ID);
  });
});

// ─── (b) negative cache ─────────────────────────────────────────────────────
describe('org layout load — unknown-slug negative cache', () => {
  it('answers repeat probes of a known-missing slug with no subrequests', async () => {
    getPublicInfoMock.mockRejectedValue(orgNotFound());

    const first = await expectThrown(baseInput({ slug: MISSING_SLUG }));
    expect(isHttpError(first, 404)).toBe(true);
    expect(getPublicInfoMock).toHaveBeenCalledTimes(1);

    for (let i = 0; i < 5; i++) {
      const repeat = await expectThrown(baseInput({ slug: MISSING_SLUG }));
      expect(isHttpError(repeat, 404)).toBe(true);
    }

    // Still one — probes 2..6 never reached the network.
    expect(getPublicInfoMock).toHaveBeenCalledTimes(1);
    expect(getBySlugMock).not.toHaveBeenCalled();
  });

  it('spends no KV operations absorbing a probe — the write budget is the thing being protected', async () => {
    getPublicInfoMock.mockRejectedValue(orgNotFound());
    await expectThrown(baseInput({ slug: MISSING_SLUG }));

    const kv = makeKv();
    await expectThrown(baseInput({ slug: MISSING_SLUG, kv }));

    expect(kv.get).not.toHaveBeenCalled();
    expect(kv.put).not.toHaveBeenCalled();
  });

  it('is per-slug — a different unknown slug is still resolved once', async () => {
    getPublicInfoMock.mockRejectedValue(orgNotFound());

    await expectThrown(baseInput({ slug: 'ghost-a' }));
    await expectThrown(baseInput({ slug: 'ghost-b' }));
    await expectThrown(baseInput({ slug: 'ghost-a' }));

    expect(getPublicInfoMock).toHaveBeenCalledTimes(2);
  });

  it('does NOT cache a non-404 failure — a broken endpoint must not mint 404s', async () => {
    getPublicInfoMock.mockRejectedValue(new ApiError(500, 'boom'));
    getBySlugMock.mockRejectedValue(new ApiError(401, 'unauthenticated'));

    await expectThrown(baseInput({ slug: ORG_SLUG }));
    await expectThrown(baseInput({ slug: ORG_SLUG }));

    // Both attempts re-tried the network; nothing was remembered.
    expect(getPublicInfoMock).toHaveBeenCalledTimes(2);
    expect(getBySlugMock).toHaveBeenCalledTimes(2);
  });

  it('does NOT cache a bare 404 — a missing route would 404 every real org', async () => {
    getPublicInfoMock.mockRejectedValue(bareNotFound());
    getBySlugMock.mockRejectedValue(new ApiError(401, 'unauthenticated'));

    await expectThrown(baseInput({ slug: ORG_SLUG }));
    await expectThrown(baseInput({ slug: ORG_SLUG }));

    expect(getPublicInfoMock).toHaveBeenCalledTimes(2);
  });

  it('expires after its TTL so a newly created org is reachable', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-27T12:00:00Z'));

    getPublicInfoMock.mockRejectedValueOnce(orgNotFound());
    await expectThrown(baseInput({ slug: MISSING_SLUG }));
    expect(getPublicInfoMock).toHaveBeenCalledTimes(1);

    // Inside the window: absorbed.
    await expectThrown(baseInput({ slug: MISSING_SLUG }));
    expect(getPublicInfoMock).toHaveBeenCalledTimes(1);

    // Past the window: the org now exists and must be served.
    vi.setSystemTime(new Date('2026-08-27T12:01:01Z'));
    getPublicInfoMock.mockResolvedValueOnce({
      ...publicOrg(),
      slug: MISSING_SLUG,
    });

    const result = await runLoad(baseInput({ slug: MISSING_SLUG }));

    expect(getPublicInfoMock).toHaveBeenCalledTimes(2);
    expect(result?.org?.id).toBe(ORG_ID);
  });
});

// ─── (c2) not-found vs unavailable ──────────────────────────────────────────
/**
 * The bottom of the load used to be one `error(404)` serving two unrelated
 * claims: "an endpoint ran and the row is not there" and "no endpoint
 * answered". Conflating them cost a real diagnosis (Codex-4p2l7) — five
 * studio E2E failures rendered "Organization not found" for orgs the fixture
 * had just verified as present, and nothing distinguished the branches.
 *
 * The status is asserted, but the MESSAGE is what these tests really pin: a
 * load-thrown error on a client-rendered subtree returns HTTP 200 with the
 * payload embedded, so the rendered sentence is the only evidence a
 * Playwright page snapshot preserves.
 */
describe('org layout load — not-found vs unavailable', () => {
  /** The `body.message` SvelteKit attaches to a thrown HttpError. */
  function messageOf(thrown: unknown): string {
    return isHttpError(thrown) ? thrown.body.message : String(thrown);
  }

  it('answers 503, not 404, when NEITHER endpoint answered', async () => {
    getPublicInfoMock.mockRejectedValue(new ApiError(500, 'boom'));
    getBySlugMock.mockRejectedValue(new ApiError(500, 'boom'));

    const thrown = await expectThrown(baseInput({ slug: ORG_SLUG }));

    expect(isHttpError(thrown, 503)).toBe(true);
    // The wording must not read as "no such org" — that is the whole point.
    expect(messageOf(thrown)).not.toMatch(/not found/i);
    expect(messageOf(thrown)).toMatch(/temporary/i);
  });

  it('says unavailable when the public call times out and the fallback is unauthenticated', async () => {
    // The shape the flake would take in CI: a slow/failed public read plus an
    // anonymous visitor, who gets 401 from the authenticated route.
    getPublicInfoMock.mockRejectedValue(new ApiError(408, 'timeout'));
    getBySlugMock.mockRejectedValue(new ApiError(401, 'unauthenticated'));

    const thrown = await expectThrown(baseInput({ slug: ORG_SLUG }));

    expect(isHttpError(thrown, 503)).toBe(true);
  });

  it('keeps 404 when the FALLBACK definitively answered not-found', async () => {
    getPublicInfoMock.mockRejectedValue(new ApiError(500, 'boom'));
    getBySlugMock.mockRejectedValue(orgNotFound());

    const thrown = await expectThrown(baseInput({ slug: MISSING_SLUG }));

    expect(isHttpError(thrown, 404)).toBe(true);
    expect(messageOf(thrown)).toMatch(/not found/i);
  });

  it('keeps 404 when the fallback RAN and returned nothing', async () => {
    // An empty result from a bare `slug = ? AND deleted_at IS NULL` lookup is
    // an answer, not a failure.
    getPublicInfoMock.mockRejectedValue(new ApiError(500, 'boom'));
    getBySlugMock.mockResolvedValue(null);

    const thrown = await expectThrown(baseInput({ slug: MISSING_SLUG }));

    expect(isHttpError(thrown, 404)).toBe(true);
  });

  it('keeps 404 for the definitive public 404 — the scan path is unchanged', async () => {
    getPublicInfoMock.mockRejectedValue(orgNotFound());

    const thrown = await expectThrown(baseInput({ slug: MISSING_SLUG }));

    expect(isHttpError(thrown, 404)).toBe(true);
    // Unchanged: a definitive 404 must not have run the fallback at all.
    expect(getBySlugMock).not.toHaveBeenCalled();
  });

  it('does not remember an unavailable slug — a 503 must never mint a 404', async () => {
    getPublicInfoMock.mockRejectedValue(new ApiError(500, 'boom'));
    getBySlugMock.mockRejectedValue(new ApiError(500, 'boom'));

    const first = await expectThrown(baseInput({ slug: ORG_SLUG }));
    const second = await expectThrown(baseInput({ slug: ORG_SLUG }));

    // Still 503 on the repeat, and still re-tried: had the outage been
    // remembered, the second call would be a cached 404 with no subrequests.
    expect(isHttpError(first, 503)).toBe(true);
    expect(isHttpError(second, 503)).toBe(true);
    expect(getPublicInfoMock).toHaveBeenCalledTimes(2);
  });
});

// ─── (d) version-read budget ────────────────────────────────────────────────
describe('org layout load — who you are here', () => {
  it('re-runs with the page on a follow or a sign-in, so the two never disagree', async () => {
    getPublicInfoMock.mockResolvedValue({ id: 'org-1', slug: ORG_SLUG });
    const input = baseInput();
    await runLoad(input);
    // The page picks For you on `app:auth` and draws it from this load's sets.
    expect(input.depends).toHaveBeenCalledWith('app:auth');
  });
});

describe('org layout load — version read budget', () => {
  // Part 10.9 (Codex-4mxee.10.9) checks the browser's copy against each set's
  // own version: the org's six (pieces, topics, portals, people, plans, its
  // info) for everyone, and the person's two (library, subscription).
  it('reads the org’s six version keys for an anonymous visitor', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());
    const kv = makeKv();

    const result = await runLoad(baseInput({ kv }));
    await result?.versions;

    expect(versionIdsRead(kv)).toEqual(
      Object.values(orgVersionKeys({ id: ORG_ID, slug: ORG_SLUG }))
    );
    expect(versionIdsRead(kv)).toHaveLength(6);
  });

  it('reads eight version keys for a signed-in visitor: the org’s and their own', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());
    const kv = makeKv();

    const result = await runLoad(baseInput({ kv, userId: 'user-9' }));
    await result?.versions;

    expect(versionIdsRead(kv)).toEqual(
      Object.values(orgVersionKeys({ id: ORG_ID, slug: ORG_SLUG }, 'user-9'))
    );
    expect(versionIdsRead(kv)).toEqual(
      expect.arrayContaining([
        `org:${ORG_ID}:content`,
        'user:user-9:library',
        `user:user-9:subscription:${ORG_ID}`,
      ])
    );
    expect(versionIdsRead(kv)).toHaveLength(8);
  });

  it('no longer reads org:config — nothing on the platform ever bumps it', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());
    const kv = makeKv();

    const result = await runLoad(baseInput({ kv, userId: 'user-9' }));
    await result?.versions;

    expect(versionIdsRead(kv)).not.toContain(`org:config:${ORG_ID}`);
  });

  it('degrades to an empty version map when KV is unbound', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());

    const result = await runLoad(baseInput({ kv: null }));

    await expect(result?.versions).resolves.toEqual({});
  });
});

// ─── (e) the frame (Codex-4mxee.4.2) ──────────────────────────────────────
describe('org layout load — the frame', () => {
  it('someone signed out is not inside, and nothing is read for them', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());

    const result = await runLoad(baseInput({ userId: null }));

    expect(result.inside).toBe(false);
    expect(isFollowingMock).not.toHaveBeenCalled();
    expect(listEnrolledCoursesMock).not.toHaveBeenCalled();
    await expect(result.yourPortals).resolves.toEqual([]);
  });

  it('a follower is inside, and the sidebar’s portals stream for them', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());
    isFollowingMock.mockResolvedValue({ following: true });
    listEnrolledCoursesMock.mockResolvedValue([
      {
        course: {
          id: 'c1',
          slug: 'descent',
          title: 'Descent',
          coverImageUrl: null,
        },
        progress: { percent: 40 },
      },
    ]);

    const result = await runLoad(baseInput({ userId: 'user-9' }));

    expect(result.inside).toBe(true);
    expect(isFollowingMock).toHaveBeenCalledWith(ORG_ID);
    // toMatchObject: part 9.2 gave the sidebar's portals `done`, `total` and
    // `howFar` (sidebar-lists.ts), which this fixture's progress does not carry.
    await expect(result.yourPortals).resolves.toMatchObject([
      {
        id: 'c1',
        slug: 'descent',
        title: 'Descent',
        coverImageUrl: null,
        percent: 40,
      },
    ]);
  });

  it('portals that could not be read are never none', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());
    isFollowingMock.mockResolvedValue({ following: true });
    listEnrolledCoursesMock.mockRejectedValue(new ApiError(503, 'API Error'));

    const result = await runLoad(baseInput({ userId: 'user-9' }));

    await expect(result.yourPortals).resolves.toBeNull();
  });

  describe('a ring for each stage of the panel’s portals', () => {
    const MARROW = 'of-blood-and-bones';
    const withLook = (look: string) => ({
      ...publicOrg(),
      slug: MARROW,
      brandFineTune: { tokenOverrides: JSON.stringify({ 'org-look': look }) },
    });
    beforeEach(() => {
      isFollowingMock.mockResolvedValue({ following: true });
      listEnrolledCoursesMock.mockResolvedValue([
        {
          course: { id: 'c1', slug: 'source', title: 'Source' },
          progress: { percent: 33, done: 1, total: 3 },
        },
      ]);
      const practice = (contentId: string, sortOrder: number) => ({
        contentId,
        sortOrder,
        title: contentId,
        contentType: 'video',
      });
      // Every portal of theirs brings its own path, in the one read.
      const path = {
        completions: [{ contentId: 'a' }],
        stages: [
          {
            id: 's1',
            sortOrder: 0,
            name: 'Arriving',
            practices: [practice('a', 0)],
          },
          {
            id: 's2',
            sortOrder: 1,
            name: 'Staying',
            practices: [practice('b', 0), practice('c', 1)],
          },
        ],
      };
      listEnrolledJourneysMock.mockResolvedValue([
        { pageId: 'p1', courseId: 'c1', slug: 'source', title: 'Source', path },
      ]);
    });
    const stagesAt = async (look: string, routeId?: string) => {
      getPublicInfoMock.mockResolvedValue(withLook(look));
      const result = await runLoad(
        baseInput({ slug: MARROW, userId: 'user-9', routeId })
      );
      const portals = await result.yourPortals;
      return portals?.map((portal) => portal.stages);
    };
    const RINGS = [
      [
        { done: 1, total: 1 },
        { done: 0, total: 2 },
      ],
    ];

    it('comes with the look, on a page drawn from the portals’ paths and on one that is not', async () => {
      expect(await stagesAt('drawn')).toEqual(RINGS);
      // Your library draws from the courses alone: the paths stream after.
      expect(await stagesAt('drawn', '/_org/[slug]/(space)/library')).toEqual(
        RINGS
      );
    });

    it('is sent to nobody else', async () => {
      expect(await stagesAt('today')).toEqual([undefined]);
    });

    it('is left out when their paths could not be read, and the portals stay', async () => {
      listEnrolledJourneysMock.mockRejectedValue(
        new ApiError(503, 'API Error')
      );
      expect(await stagesAt('drawn')).toEqual([undefined]);
    });
  });

  it('a signed-in visitor is not inside, and no portals are read', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());

    const result = await runLoad(baseInput({ userId: 'user-9' }));

    expect(result.inside).toBe(false);
    expect(listEnrolledCoursesMock).not.toHaveBeenCalled();
  });

  it('the sidebar’s fold is the remembered one, else the default', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());
    const input = baseInput();
    (input.cookies.get as ReturnType<typeof vi.fn>).mockReturnValue(
      'wide:fold,narrow:open'
    );

    expect((await runLoad(input)).sidebarFold).toEqual({
      wide: true,
      narrow: false,
    });
    expect((await runLoad(baseInput())).sidebarFold).toEqual({
      wide: false,
      narrow: true,
    });
  });
});

// ─── (f) the sets: awaited only where they are drawn (Codex-4mxee.10.10) ───
describe('org layout load — the sets wait only on a place drawn from them', () => {
  const KIND = '/_org/[slug]/(space)/[kind=kind]';
  const FOR_YOU = '/_org/[slug]/(space)';
  const LIBRARY = '/_org/[slug]/(space)/library';
  const TOPIC = '/_org/[slug]/(space)/topics/[topicSlug]';
  // A place drawn from none of the sets (its own load reads its page).
  const MEMBERSHIP = '/_org/[slug]/(space)/membership';

  /** Whether the load answered before `ms` passed. */
  async function answersWithin(input: LoadInput, ms: number) {
    const timeout = new Promise<'waited'>((ok) =>
      setTimeout(() => ok('waited'), ms)
    );
    return Promise.race([runLoad(input), timeout]);
  }

  it('a local-first place waits for the sets it draws, and the rest stream', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());
    isFollowingMock.mockResolvedValue({ following: true });

    const result = await runLoad(
      baseInput({ userId: 'user-9', routeId: KIND })
    );

    // Watch draws the kinds, the topics and the standing: the catalogue's
    // other parts and the activity stream (part 10.10's follow-up: the frame
    // waits for the PARTS a place draws).
    expect(result.sets).toMatchObject({ orgId: ORG_ID });
    expect(Object.keys(result.sets?.catalogue ?? {}).sort()).toEqual([
      'kinds',
      'startHere',
      'topics',
    ]);
    expect(result.sets?.standing).toBeDefined();
    expect(result.sets?.activity).toBeUndefined();
    const later = await result.setsLater;
    expect(Object.keys(later?.catalogue ?? {}).sort()).toEqual([
      'appIcon',
      'people',
      'plans',
      'portalCounts',
      'portals',
    ]);
    expect(later?.standing).toBeUndefined();
    expect(Object.keys(later?.activity ?? {}).sort()).toEqual([
      'courses',
      'since',
      'underWay',
      'underWayIds',
      'yours',
    ]);
  });

  it('Your library waits for the topics and your portals alone, never the kinds', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());
    isFollowingMock.mockResolvedValue({ following: true });
    // The kinds never answer: the library's first answer must not wait.
    getPublicContentMock.mockReturnValue(new Promise(() => {}));

    const result = await answersWithin(
      baseInput({ userId: 'user-9', routeId: LIBRARY }),
      500
    );

    expect(result).not.toBe('waited');
    if (result === 'waited') return;
    expect(Object.keys(result.sets?.catalogue ?? {})).toEqual(['topics']);
    expect(Object.keys(result.sets?.activity ?? {})).toEqual(['courses']);
    expect(result.sets?.standing).toBeUndefined();
  });

  // The owner, 2026-12-17: a topic streams its portals, so its frame data
  // stays at 24 kB. Its first page draws Go deeper's box and the facts' count
  // from the portals' counts; the rows land with the rest.
  it('a topic waits for its portals’ counts and streams the portals: one read of them', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());
    isFollowingMock.mockResolvedValue({ following: true });
    listPublishedJourneysMock.mockResolvedValue([
      { pageId: 'p1', courseId: 'c1', categorySlugs: ['healing'] },
    ]);

    const result = await runLoad(
      baseInput({ userId: 'user-9', routeId: TOPIC })
    );

    expect(Object.keys(result.sets?.catalogue ?? {}).sort()).toEqual([
      'kinds',
      'people',
      'portalCounts',
      'startHere',
      'topics',
    ]);
    expect(result.sets?.catalogue?.portalCounts).toEqual({
      ok: true,
      value: { healing: 1 },
    });
    const later = await result.setsLater;
    expect(later?.catalogue?.portals).toEqual({
      ok: true,
      value: [{ pageId: 'p1', courseId: 'c1', categorySlugs: ['healing'] }],
    });
    expect(listPublishedJourneysMock).toHaveBeenCalledTimes(1);
  });

  // The owner, 2026-12-17: "Stream it too". A topic streams this person's own
  // rows as well, so its frame data stays at 24 kB for a member too: its
  // first page waits for the ids of what is under way (Carry on's box), and
  // the rows and the portals you are in land with the rest.
  it('a topic waits for the ids of what is under way and streams your own rows: one read of them', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());
    isFollowingMock.mockResolvedValue({ following: true });

    const result = await runLoad(
      baseInput({ userId: 'user-9', routeId: TOPIC })
    );

    expect(Object.keys(result.sets?.activity ?? {})).toEqual(['underWayIds']);
    expect(result.sets?.activity?.underWayIds?.ok).toBe(true);
    const later = await result.setsLater;
    expect(Object.keys(later?.activity ?? {}).sort()).toEqual([
      'courses',
      'since',
      'underWay',
      'yours',
    ]);
    expect(getUserLibraryMock).toHaveBeenCalledTimes(1);
  });

  it('the rest is read only once the parts drawn here are in: it never queues ahead of them', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());
    isFollowingMock.mockResolvedValue({ following: true });
    let release: (value: unknown) => void = () => {};
    listEnrolledCoursesMock.mockReturnValue(
      new Promise((ok) => {
        release = ok;
      })
    );

    const load = runLoad(baseInput({ userId: 'user-9', routeId: LIBRARY }));
    await new Promise((ok) => setTimeout(ok, 50));
    // Your portals (drawn here) are not in yet: no kind (streamed) is asked for.
    expect(getPublicContentMock).not.toHaveBeenCalled();
    release([]);
    const result = await load;
    await result.setsLater;
    expect(getPublicContentMock).toHaveBeenCalled();
  });

  it('every other place streams them: its first answer waits on none of their reads', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());
    isFollowingMock.mockResolvedValue({ following: true });
    let release: (value: unknown) => void = () => {};
    getPublicContentMock.mockReturnValue(
      new Promise((ok) => {
        release = ok;
      })
    );

    const result = await answersWithin(
      baseInput({ userId: 'user-9', routeId: MEMBERSHIP }),
      500
    );

    expect(result).not.toBe('waited');
    if (result === 'waited') return;
    expect(result.sets).toBeNull();
    expect(result.setsLater).toBeInstanceOf(Promise);
    // Streamed, the browser still keeps all three for the next move.
    release({
      items: [],
      pagination: { page: 1, limit: 50, total: 0, totalPages: 0 },
    });
    const later = await result.setsLater;
    expect(later).toMatchObject({ orgId: ORG_ID });
    expect(Object.keys(later ?? {})).toEqual(
      expect.arrayContaining(['catalogue', 'standing', 'activity'])
    );
  });

  it('hands your standing on by itself where a look draws Explore, whatever the rest waits for', async () => {
    const slug = 'of-blood-and-bones';
    const at = (look: string, routeId: string) => {
      getPublicInfoMock.mockResolvedValue({
        ...publicOrg(),
        slug,
        brandFineTune: { tokenOverrides: JSON.stringify({ 'org-look': look }) },
      });
      return runLoad(baseInput({ slug, userId: 'user-9', routeId }));
    };
    const EXPLORE = '/_org/[slug]/(space)/explore';
    isFollowingMock.mockResolvedValue({ following: true });
    // The kinds never come, and the one piece with them.
    getPublicContentMock.mockReturnValue(new Promise(() => {}));

    const { standingLater } = await at('drawn', EXPLORE);
    expect(await standingLater).toMatchObject({
      ok: true,
      value: { following: true },
    });
    // The gate, the sets and this are one question.
    expect(isFollowingMock).toHaveBeenCalledTimes(1);

    // Among the sets where a place waits for some; and no other space has it.
    const portals = await at('drawn', '/_org/[slug]/(space)/portals');
    expect(portals.standingLater).toBeNull();
    expect((await at('today', EXPLORE)).standingLater).toBeNull();
  });

  it('nothing is read for a signed-in visitor who is not inside', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());

    const result = await runLoad(baseInput({ userId: 'user-9' }));

    expect(result.sets).toBeNull();
    expect(result.setsLater).toBeNull();
    expect(getPublicContentMock).not.toHaveBeenCalled();
  });

  // Part 10.10: For you is drawn from the catalogue, read once the gate has
  // said you are inside (its address is the Front's for anyone else).
  it('For you waits for the catalogue, once you are inside; your own half streams', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());
    isFollowingMock.mockResolvedValue({ following: true });

    const result = await runLoad(
      baseInput({ userId: 'user-9', routeId: FOR_YOU })
    );

    // Its newest and its picks: the kinds and the portals. The topics' row
    // and the welcome's plans stream with your own half.
    expect(Object.keys(result.sets?.catalogue ?? {}).sort()).toEqual([
      'kinds',
      'portals',
      'startHere',
    ]);
    expect(result.sets?.standing).toBeUndefined();
    const later = await result.setsLater;
    expect(later?.standing).toBeDefined();
    expect(later?.activity).toBeDefined();
    expect(Object.keys(later?.catalogue ?? {}).sort()).toEqual([
      'appIcon',
      'people',
      'plans',
      'portalCounts',
      'topics',
    ]);
  });
});

// Codex-4mxee.13.1: every read here that falls back to an empty value marks
// the request (`markNotKept`), so the edge keeps no copy of an org's Front
// drawn from a part that is missing.
describe('org layout load — a read that is not whole marks the request', () => {
  it('marks nothing when the org and its plans are read whole', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());
    const input = baseInput();

    const result = await runLoad(input);
    await result.subscriptionContext;

    expect(input.locals.notKept).toBeUndefined();
  });

  it('marks an org read the worker says is partial', async () => {
    getPublicInfoMock.mockResolvedValue({ ...publicOrg(), partial: true });
    const input = baseInput();

    await runLoad(input);

    expect(input.locals.notKept).toContain('org');
  });

  it('marks a plans read that failed and fell back to none', async () => {
    getPublicInfoMock.mockResolvedValue(publicOrg());
    tiersListMock.mockRejectedValue(new Error('tiers down'));
    const input = baseInput();

    const result = await runLoad(input);
    expect(await result.subscriptionContext).toEqual({ tiers: [] });

    expect(input.locals.notKept).toContain('tiers');
  });

  it('marks an org read only through the fallback', async () => {
    getPublicInfoMock.mockRejectedValue(new ApiError(500, 'boom'));
    getBySlugMock.mockResolvedValue({ id: ORG_ID, slug: ORG_SLUG, name: 'x' });
    const input = baseInput();

    await runLoad(input);

    expect(input.locals.notKept).toContain('org');
  });
});
