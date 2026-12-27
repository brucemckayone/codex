// @vitest-environment node

/**
 * A session the hook still takes for a good one and the api refuses. The studio
 * sends it to sign in, and sign in sends somebody signed in on to where they
 * were going, which is the studio: without an end, unless the cookie goes.
 *
 * The redirects are followed by hand between the two real loads, and who is
 * signed in is read off the browser's cookie each time, as the hook does. The
 * browser stood in for here takes no notice of a `Secure` cookie on plain http,
 * as a real one does: on this Mac the round never ended for that.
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

/** Where the app runs: here on plain http, and on the live site. */
const HERE = {
  origin: 'http://studio-alpha.lvh.me:3010',
  env: { ENVIRONMENT: 'development' },
  given: { path: '/', domain: '.lvh.me', secure: false },
};
const LIVE = {
  origin: 'https://studio-alpha.revelations.studio',
  env: { ENVIRONMENT: 'production' },
  given: { path: '/', domain: '.revelations.studio', secure: true },
};
const BUILDER = '/studio/journeys/one/page?preview=1';

/** Go to an address and follow where it sends you; the pages, and the last one's data. */
async function follow(address: string, { origin, env } = HERE) {
  const held = new Map<string, string>([
    [COOKIES.SESSION_NAME, 'a-session'],
    [COOKIES.WHO_NAME, 'u1'],
  ]);
  const cookies = {
    get: (name: string) => held.get(name),
    set: vi.fn(),
    // Kit says `Secure` by itself, unless it is told not to.
    delete: vi.fn((name: string, how: { secure?: boolean }) => {
      if (origin.startsWith('https:') || how.secure === false)
        held.delete(name);
    }),
  };
  const visited: string[] = [];
  let next = address;
  // A browser gives up at about twenty.
  while (visited.length < 20) {
    visited.push(next);
    const url = new URL(next, origin);
    const page = url.pathname === '/login' ? login : studio;
    try {
      const data = await page.load({
        locals: {
          user: held.has(COOKIES.SESSION_NAME)
            ? { id: 'u1', name: 'C', email: 'c@x' }
            : null,
        },
        parent: async () => ({
          org: { id: 'org-1', name: 'Studio Alpha', slug: 'studio-alpha' },
        }),
        depends: vi.fn(),
        platform: { env },
        cookies,
        request: new Request(url, { headers: { host: url.host } }),
        setHeaders: vi.fn(),
        url,
      } as never);
      return { visited, data, cookies, held };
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
  it.each([
    ['on plain http', HERE],
    ['on the live site', LIVE],
  ])('ends on the sign in form, which goes back to where they were: %s', async (_, where) => {
    getMyMembership.mockRejectedValue(new ApiError(401, 'Unauthorized'));
    const { visited, data, cookies, held } = await follow(BUILDER, where);
    expect(visited).toEqual([
      BUILDER,
      `/login?redirect=${encodeURIComponent(BUILDER)}`,
    ]);
    expect(data).toEqual({ redirect: BUILDER });
    // As they were given, or the browser keeps them; and who it was goes too.
    expect(cookies.delete.mock.calls).toEqual([
      [COOKIES.SESSION_NAME, where.given],
      [COOKIES.WHO_NAME, where.given],
    ]);
    expect([...held]).toEqual([]);
  });

  it('is kept when the read only failed: that says nothing of the session', async () => {
    getMyMembership.mockRejectedValue(new ApiError(502, 'Bad gateway'));
    await expect(follow(BUILDER)).rejects.toMatchObject({ status: 503 });
  });
});
