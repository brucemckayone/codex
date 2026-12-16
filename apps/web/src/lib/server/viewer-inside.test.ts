// @vitest-environment node
/**
 * The inside gate (Codex-4mxee.4.2): following, bought or a member gets the
 * frame; anyone else, and anyone signed out, keeps today's pages.
 *
 * A signal that is not read is UNKNOWN, never "no" (Codex-4mxee.10.8): the
 * rate limit refused a follower's reads for a minute and the gate turned them
 * into a visitor (places 303'd to Explore). The fake's `status: 'active'` is
 * what organization-api now sends (organization-service-my-membership.test.ts
 * pins it); before that fix it was a field the real API never sent.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('$lib/observability', () => ({
  logger: { warn: vi.fn() },
}));

import { isInside, readInsideSignals, readViewerInside } from './viewer-inside';

const ORG = '0b8f3c2e-5a4d-4e1f-9c7b-2d6a8e9f1a3b';

function fakeApi({
  following = false,
  role = null as string | null,
  status = 'active',
  purchased = 0,
  fail = [] as string[],
} = {}) {
  const maybe = <T>(name: string, value: T) =>
    fail.includes(name)
      ? Promise.reject(new Error(`${name} down`))
      : Promise.resolve(value);
  return {
    org: {
      isFollowing: vi.fn(() => maybe('following', { following })),
      getMyMembership: vi.fn(() =>
        maybe('member', {
          role,
          status,
          joinedAt: null,
          pendingOwnershipOffer: null,
        })
      ),
    },
    access: {
      getUserLibrary: vi.fn((params?: URLSearchParams) =>
        maybe('bought', {
          items: [],
          pagination: { page: 1, limit: 1, total: purchased, totalPages: 1 },
          params: params?.toString(),
        })
      ),
    },
  };
}

type Api = Parameters<typeof readInsideSignals>[0];
const asApi = (fake: ReturnType<typeof fakeApi>) => fake as unknown as Api;

describe('isInside', () => {
  it('is inside on any one signal, and only then', () => {
    const none = { following: false, member: false, bought: false };
    expect(isInside(none)).toBe(false);
    expect(isInside({ ...none, following: true })).toBe(true);
    expect(isInside({ ...none, member: true })).toBe(true);
    expect(isInside({ ...none, bought: true })).toBe(true);
  });

  it('a signal not read counts as inside: only three answered noes make a visitor', () => {
    const none = { following: false, member: false, bought: false };
    expect(isInside({ ...none, following: null })).toBe(true);
    expect(isInside({ ...none, member: null })).toBe(true);
    expect(isInside({ ...none, bought: null })).toBe(true);
    expect(isInside({ following: null, member: null, bought: null })).toBe(
      true
    );
  });
});

describe('readInsideSignals', () => {
  it('a follower is following', async () => {
    const api = fakeApi({ following: true });
    expect(await readInsideSignals(asApi(api), ORG)).toEqual({
      following: true,
      member: false,
      bought: false,
    });
  });

  it('any active membership is a member, a subscriber included', async () => {
    for (const role of ['owner', 'creator', 'member', 'subscriber']) {
      const signals = await readInsideSignals(asApi(fakeApi({ role })), ORG);
      expect(signals.member, role).toBe(true);
    }
  });

  it('an invited or inactive membership is not', async () => {
    for (const status of ['invited', 'inactive']) {
      const api = fakeApi({ role: 'member', status });
      expect((await readInsideSignals(asApi(api), ORG)).member, status).toBe(
        false
      );
    }
  });

  it('bought reads this org’s one-off purchases, one row', async () => {
    const api = fakeApi({ purchased: 3 });
    expect((await readInsideSignals(asApi(api), ORG)).bought).toBe(true);
    const params = api.access.getUserLibrary.mock.calls[0]?.[0];
    expect(params?.get('organizationId')).toBe(ORG);
    expect(params?.get('accessType')).toBe('purchased');
    expect(params?.get('limit')).toBe('1');
  });

  it('a read that fails reads as unknown, never no; the others still count', async () => {
    const api = fakeApi({
      following: true,
      purchased: 1,
      fail: ['member', 'bought'],
    });
    expect(await readInsideSignals(asApi(api), ORG)).toEqual({
      following: true,
      member: null,
      bought: null,
    });
  });
});

describe('readViewerInside', () => {
  it('reads nothing for someone signed out', async () => {
    const api = fakeApi({ following: true });
    expect(await readViewerInside(asApi(api), ORG, null)).toBe(false);
    expect(api.org.isFollowing).not.toHaveBeenCalled();
    expect(api.org.getMyMembership).not.toHaveBeenCalled();
    expect(api.access.getUserLibrary).not.toHaveBeenCalled();
  });

  it('a signed-in visitor with no signal is not inside', async () => {
    expect(await readViewerInside(asApi(fakeApi()), ORG, { id: 'u1' })).toBe(
      false
    );
  });

  it('a signed-in follower is inside', async () => {
    const api = fakeApi({ following: true });
    expect(await readViewerInside(asApi(api), ORG, { id: 'u1' })).toBe(true);
  });

  it('a follower whose organization-api reads are refused (rate limited) is still inside', async () => {
    const api = fakeApi({ following: true, fail: ['following', 'member'] });
    expect(await readViewerInside(asApi(api), ORG, { id: 'u1' })).toBe(true);
  });

  it('with every read refused, someone signed in is still inside', async () => {
    const api = fakeApi({ fail: ['following', 'member', 'bought'] });
    expect(await readViewerInside(asApi(api), ORG, { id: 'u1' })).toBe(true);
  });
});
