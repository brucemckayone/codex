/**
 * Studio membership gate — a FAILED read is a retryable 503, not an eviction
 * (Codex-61zsk.22).
 *
 * Seen twice at a load average near 30: a signed-in owner navigating to their
 * own studio landed on `/?error=access_denied`. The gate caught a failed
 * membership read and handed back `role: null`, which is also the endpoint's
 * answer for a genuine non-member, so a backend blip read as "not a member".
 *
 * The endpoint admits non-members on purpose and answers them 200 with
 * `role: null`, so the two cases are separable here: a resolved `null` is an
 * answer (redirect), a rejection is a failure (503). The non-member and
 * `member` cases are asserted too, so a load that simply stopped redirecting
 * cannot pass the failure case.
 */

import { isHttpError, isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getMyMembership = vi.hoisted(() => vi.fn());

// `$lib/remote/org.remote` builds a remote `query()` at module scope, which
// needs SvelteKit app hooks a unit test has no access to.
vi.mock('$lib/remote/org.remote', () => ({
  getMyOrganizations: vi.fn(async () => []),
}));
vi.mock('$lib/server/api', () => ({
  createServerApi: () => ({
    org: { getMyMembership },
    content: { list: vi.fn(async () => ({ pagination: { total: 0 } })) },
  }),
}));
vi.mock('$lib/observability', () => ({
  logger: {
    startTimer: vi.fn(() => ({ end: vi.fn() })),
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

const { load } = await import('../+layout.server');
const { ApiError } = await import('$lib/api/errors');

const ORG = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Studio Alpha',
  slug: 'studio-alpha',
};

type LoadEvent = Parameters<typeof load>[0];

function runLoad() {
  return load({
    locals: { user: { id: 'u1', name: 'Creator', email: 'c@example.test' } },
    parent: async () => ({ org: ORG }),
    depends: vi.fn(),
    platform: {},
    cookies: { delete: vi.fn() },
    request: new Request('http://studio-alpha.lvh.me:3010/studio'),
    setHeaders: vi.fn(),
    url: new URL('http://studio-alpha.lvh.me:3010/studio'),
  } as unknown as LoadEvent);
}

/** What the load threw, or `undefined` when it returned. */
async function thrownBy(run: () => unknown): Promise<unknown> {
  try {
    await run();
    return undefined;
  } catch (e) {
    return e;
  }
}

describe('studio membership gate', () => {
  beforeEach(() => {
    getMyMembership.mockReset();
  });

  it('answers a failed membership read with a 503, not the access-denied redirect', async () => {
    getMyMembership.mockRejectedValue(new Error('upstream timed out'));

    const thrown = await thrownBy(runLoad);

    expect(isRedirect(thrown)).toBe(false);
    expect(isHttpError(thrown, 503)).toBe(true);
  });

  // A 401 is the session ending between the hook and this read (codex-review):
  // a retry cannot help, so it goes to sign in, back to where it was.
  it('sends a read refused for its session (401) to sign in, not to a retry', async () => {
    getMyMembership.mockRejectedValue(new ApiError(401, 'Unauthorized'));

    const thrown = await thrownBy(runLoad);

    expect(isRedirect(thrown) && thrown.location).toBe(
      '/login?redirect=%2Fstudio'
    );
  });

  it('still redirects a genuine non-member, whose read answers role: null', async () => {
    getMyMembership.mockResolvedValue({ role: null, joinedAt: null });

    const thrown = await thrownBy(runLoad);

    expect(isRedirect(thrown)).toBe(true);
    expect(isRedirect(thrown) && thrown.location).toBe('/?error=access_denied');
    // The read-after-write retry (Codex-jko8i) re-read before giving up.
    expect(getMyMembership.mock.calls.length).toBeGreaterThan(1);
  });

  it('still redirects a plain member, who has no studio', async () => {
    getMyMembership.mockResolvedValue({ role: 'member', joinedAt: null });

    const thrown = await thrownBy(runLoad);

    expect(isRedirect(thrown) && thrown.location).toBe('/?error=access_denied');
  });

  it('lets the owner in', async () => {
    getMyMembership.mockResolvedValue({ role: 'owner', joinedAt: null });

    const data = await runLoad();

    expect(data).toMatchObject({ userRole: 'owner', org: { id: ORG.id } });
  });
});

/*
 * The guard reads FRESH (Codex-4mxee.10.18 step 12). organization-api caches
 * a person's membership row; the studio's guard asks past that cache on every
 * attempt (`?fresh=true`), so a removed member is refused on their very next
 * load, before their version's bump has landed, and the read-after-write
 * retry above still sees a row a moment old.
 */
describe('studio membership gate reads past the cache', () => {
  beforeEach(() => {
    getMyMembership.mockReset();
  });

  it('asks every attempt fresh', async () => {
    getMyMembership.mockResolvedValue({ role: null, joinedAt: null });

    await thrownBy(runLoad);

    expect(getMyMembership.mock.calls.length).toBeGreaterThan(1);
    for (const call of getMyMembership.mock.calls) {
      expect(call).toEqual([ORG.id, { fresh: true }]);
    }
  });

  it('refuses a member removed a moment ago on their next load', async () => {
    // Their cached row still says admin until the bump lands; the fresh read
    // is the database's, which says no member.
    getMyMembership.mockImplementation(
      async (_id: string, options?: { fresh?: boolean }) =>
        options?.fresh
          ? { role: null, joinedAt: null }
          : { role: 'admin', joinedAt: null }
    );

    const thrown = await thrownBy(runLoad);

    expect(isRedirect(thrown) && thrown.location).toBe('/?error=access_denied');
  });
});
