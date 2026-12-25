// @vitest-environment node

/**
 * A session the hook still takes for a good one and the api refuses. The studio
 * sends it to sign in, and sign in sends somebody signed in on to where they
 * were going, which is the studio: without an end, unless the cookie goes.
 *
 * The redirects are followed by hand between the two real loads, and who is
 * signed in is read off the browser's cookie each time, as the hook does.
 */
import { COOKIES } from '@codex/constants';
import { isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getMyMembership = vi.hoisted(() => vi.fn());
vi.mock('$lib/remote/org.remote', () => ({
  getMyOrganizations: vi.fn(async () => []),
}));
vi.mock('$lib/server/api', () => ({
  serverApiUrl: () => 'http://auth.test',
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

const studio = await import('../+layout.server');
const login = await import('../../../../(auth)/login/+page.server');
const { ApiError } = await import('$lib/api/errors');

const SPACE = 'http://studio-alpha.lvh.me:3010';
const BUILDER = '/studio/journeys/one/page?preview=1';

/** Go to an address and follow where it sends you; the pages, and the last one's data. */
async function follow(address: string) {
  let session: string | undefined = 'a-session';
  const cookies = {
    get: () => session,
    set: vi.fn(),
    delete: vi.fn((name: string) => {
      if (name === COOKIES.SESSION_NAME) session = undefined;
    }),
  };
  const visited: string[] = [];
  let next = address;
  // A browser gives up at about twenty.
  while (visited.length < 20) {
    visited.push(next);
    const url = new URL(next, SPACE);
    const page = url.pathname === '/login' ? login : studio;
    try {
      const data = await page.load({
        locals: {
          user: session ? { id: 'u1', name: 'C', email: 'c@x' } : null,
        },
        parent: async () => ({
          org: { id: 'org-1', name: 'Studio Alpha', slug: 'studio-alpha' },
        }),
        depends: vi.fn(),
        platform: undefined,
        cookies,
        setHeaders: vi.fn(),
        url,
      } as never);
      return { visited, data, cookies };
    } catch (thrown) {
      if (!isRedirect(thrown)) throw thrown;
      next = thrown.location;
    }
  }
  throw new Error(`no end: ${visited.slice(0, 4).join(' then ')} …`);
}

beforeEach(() => {
  getMyMembership.mockReset();
});

describe('a session the api refuses and the hook does not', () => {
  it('ends on the sign in form, which goes back to where they were', async () => {
    getMyMembership.mockRejectedValue(new ApiError(401, 'Unauthorized'));
    const { visited, data, cookies } = await follow(BUILDER);
    expect(visited).toEqual([
      BUILDER,
      `/login?redirect=${encodeURIComponent(BUILDER)}`,
    ]);
    expect(data).toEqual({ redirect: BUILDER });
    // On the domain it was set for, or the browser keeps it.
    expect(cookies.delete).toHaveBeenCalledWith(COOKIES.SESSION_NAME, {
      path: '/',
      domain: '.lvh.me',
    });
  });

  it('is kept when the read only failed: that says nothing of the session', async () => {
    getMyMembership.mockRejectedValue(new ApiError(502, 'Bad gateway'));
    await expect(follow(BUILDER)).rejects.toMatchObject({ status: 503 });
  });
});
