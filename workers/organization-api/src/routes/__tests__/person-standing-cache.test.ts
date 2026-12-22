/**
 * A person's own standing at one org, cached (Codex-4mxee.10.18 step 12):
 * `GET /followers/me` and `GET /members/my-membership` answer from KV under
 * the person's own version, and every write to either row bumps it.
 *
 * What the file proves, both ways:
 * - a read misses once and then answers from the cache;
 * - each write bumps the read it changes: follow, unfollow (written BEFORE the
 *   write answers, as the Front reads it again at once), a member's role
 *   change, removal and invite (the member's own version), an org's creation
 *   (its owner's row written through);
 * - another person's cached value is never served (two users, one org), nor
 *   one org's in another;
 * - a failed cache read falls back to the database, with no error;
 * - `fresh=true` never reads the cache (the studio guard's retry);
 * - the access check never reads it: a policy that needs a membership reads
 *   its own check, so a cached "owner" row grants nothing.
 *
 * TEST SHAPE as `members-cache-invalidation.test.ts`: the REAL `procedure()`,
 * policy and cache plumbing run, driven through `app.fetch()` with a real
 * ExecutionContext. Stubbed: the session (a middleware sets the user), the
 * OrganizationService (spies, so no Neon call fires), `createDbClient`, and
 * CACHE_KV (an in-memory double that records every key it is given).
 */

import {
  createExecutionContext,
  env,
  waitOnExecutionContext,
} from 'cloudflare:test';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Seams ───────────────────────────────────────────────────────────────────

const orgSpies = {
  get: vi.fn(),
  isFollowing: vi.fn(),
  followOrganization: vi.fn(),
  unfollowOrganization: vi.fn(),
  findActiveMembership: vi.fn(),
  getMyMembership: vi.fn(),
  updateMemberRole: vi.fn(),
  removeMember: vi.fn(),
  inviteMember: vi.fn(),
  create: vi.fn(),
};

vi.mock('@codex/organization', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/organization')>();
  return {
    ...actual,
    OrganizationService: vi.fn(() => orgSpies),
    DevDomainService: vi.fn(() => ({ ensureDevDomain: vi.fn(async () => {}) })),
  };
});

const dbStub = {
  query: {
    // The policy's own membership read: `undefined` is "not a member".
    organizationMemberships: { findFirst: vi.fn(async () => undefined) },
    organizations: { findFirst: vi.fn(async () => undefined) },
  },
};

vi.mock('@codex/database', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/database')>();
  return { ...actual, createDbClient: vi.fn(() => dbStub) };
});

import {
  BASE_VERSION,
  buildVersionedCacheKey,
  buildVersionKey,
  CacheType,
} from '@codex/cache';
import { membershipCacheKey } from '@codex/worker-utils';
import followers from '../followers';
import members from '../members';
import organizations from '../organizations';

// ─── The KV double ───────────────────────────────────────────────────────────

function makeKv() {
  const store = new Map<string, string>();
  const puts: string[] = [];
  let failReads = false;
  let putMs = 5;
  return {
    store,
    puts,
    failReadsOnce: () => {
      failReads = true;
    },
    /** How long a write takes to land, ms. */
    slowWrites: (ms: number) => {
      putMs = ms;
    },
    get: vi.fn(async (key: string, type?: string) => {
      if (failReads && key.startsWith('cache:')) {
        failReads = false;
        throw new Error('KV unavailable');
      }
      const raw = store.get(key);
      if (raw === undefined) return null;
      return type === 'json' ? JSON.parse(raw) : raw;
    }),
    // A write takes a moment, as KV's does: a bump the route does not wait
    // for has not landed when the route answers.
    put: vi.fn(async (key: string, value: string) => {
      await new Promise((resolve) => setTimeout(resolve, putMs));
      puts.push(key);
      store.set(key, value);
    }),
    delete: vi.fn(async (key: string) => {
      store.delete(key);
    }),
    list: vi.fn(async () => ({ keys: [], list_complete: true })),
  };
}

// ─── Fixtures ────────────────────────────────────────────────────────────────

const ORG = '5d333333-3333-4333-8333-333333333333';
const OTHER_ORG = '5d444444-4444-4444-8444-444444444444';
const NEW_ORG = '5d555555-5555-4555-8555-555555555555';
/** `userIdSchema` is `[a-zA-Z0-9]+`. */
const PRIYA = 'priyastanding1';
const JAMES = 'jamesstanding1';
const ADMIN = 'adminstanding1';
const JOINED_AT = '2026-01-01T00:00:00.000Z';
const CREATED_AT = '2026-12-21T10:00:00.000Z';

const USERS: Record<string, { id: string; email: string; role: string }> = {
  [PRIYA]: { id: PRIYA, email: 'priya@test.com', role: 'customer' },
  [JAMES]: { id: JAMES, email: 'james@test.com', role: 'customer' },
  [ADMIN]: { id: ADMIN, email: 'admin@test.com', role: 'creator' },
};

let kv: ReturnType<typeof makeKv>;
let testEnv: typeof env;
/** Who follows which org, as the database would answer. */
let follows: Set<string>;
/** Active membership rows, `${orgId}:${userId}` → role. */
let roles: Map<string, string>;

function buildApp() {
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    const id = c.req.header('x-test-user') ?? PRIYA;
    const user = USERS[id];
    c.set('user', user);
    // A session per person, unique to this file: the `api` rate limit counts
    // by it, and `singleWorker` shares one limiter across every test file.
    c.set('session', { id: `sess_person_standing_${id}`, userId: id });
    await next();
  });
  app.route('/api/organizations/:id/followers', followers);
  app.route('/api/organizations/:id/members', members);
  app.route('/api/organizations', organizations);
  return app;
}

/**
 * One request, answered but NOT drained: its `waitUntil` work (a bump it did
 * not wait for) may still be in flight until `drain()`.
 */
async function sendHeld(
  path: string,
  init: RequestInit & { method?: string; as?: string } = {}
): Promise<{ res: Response; drain: () => Promise<void> }> {
  const ec = createExecutionContext();
  const { as = PRIYA, ...rest } = init;
  const headers = new Headers(rest.headers);
  headers.set('x-test-user', as);
  const res = await buildApp().fetch(
    new Request(`http://organization-api.test${path}`, { ...rest, headers }),
    testEnv,
    ec
  );
  return { res, drain: () => waitOnExecutionContext(ec) };
}

/** One request; `beforeDrain` sees the KV as it stood when it answered. */
async function send(
  path: string,
  init: RequestInit & { method?: string; as?: string } = {},
  beforeDrain?: () => void
): Promise<Response> {
  const { res, drain } = await sendHeld(path, init);
  beforeDrain?.();
  await drain();
  return res;
}

const dataOf = async <T>(res: Response): Promise<T> =>
  ((await res.json()) as { data: T }).data;

const following = (orgId: string, as = PRIYA) =>
  send(`/api/organizations/${orgId}/followers/me`, { as });
const membership = (orgId: string, as = PRIYA, fresh = false) =>
  send(
    `/api/organizations/${orgId}/members/my-membership${fresh ? '?fresh=true' : ''}`,
    { as }
  );
const versionKey = (userId: string) =>
  buildVersionKey(CacheType.COLLECTION_USER_LIBRARY(userId));

beforeEach(() => {
  vi.clearAllMocks();
  kv = makeKv();
  testEnv = {
    ...env,
    ENVIRONMENT: 'test',
    CACHE_KV: kv,
  } as unknown as typeof env;
  follows = new Set();
  roles = new Map();

  orgSpies.isFollowing.mockImplementation(
    async (orgId: string, userId: string) => follows.has(`${orgId}:${userId}`)
  );
  orgSpies.followOrganization.mockImplementation(
    async (orgId: string, userId: string) => {
      follows.add(`${orgId}:${userId}`);
    }
  );
  orgSpies.unfollowOrganization.mockImplementation(
    async (orgId: string, userId: string) => {
      follows.delete(`${orgId}:${userId}`);
    }
  );
  orgSpies.findActiveMembership.mockImplementation(
    async (orgId: string, userId: string) => {
      const role = roles.get(`${orgId}:${userId}`);
      return role ? { role, joinedAt: JOINED_AT } : null;
    }
  );
  // The service's own composition: the row it is handed (or reads itself),
  // the offer read live.
  orgSpies.getMyMembership.mockImplementation(
    async (
      orgId: string,
      userId: string,
      known?: { membership: { role: string; joinedAt: string } | null }
    ) => {
      const row = known
        ? known.membership
        : await orgSpies.findActiveMembership(orgId, userId);
      return {
        role: row?.role ?? null,
        status: row ? 'active' : null,
        joinedAt: row?.joinedAt ?? null,
        pendingOwnershipOffer: null,
      };
    }
  );
  orgSpies.get.mockResolvedValue({ id: ORG, name: 'Show', slug: 'show' });
  orgSpies.updateMemberRole.mockImplementation(
    async (orgId: string, userId: string, role: string) => {
      roles.set(`${orgId}:${userId}`, role);
      return {
        id: 'membership-1',
        userId,
        role,
        status: 'active',
        joinedAt: new Date(JOINED_AT),
      };
    }
  );
  orgSpies.removeMember.mockImplementation(
    async (orgId: string, userId: string) => {
      roles.delete(`${orgId}:${userId}`);
    }
  );
  orgSpies.create.mockImplementation(
    async (_input: unknown, userId: string) => {
      roles.set(`${NEW_ORG}:${userId}`, 'owner');
      return {
        id: NEW_ORG,
        name: 'New Org',
        slug: 'new-org-standing',
        createdAt: new Date(CREATED_AT),
        updatedAt: new Date(CREATED_AT),
      };
    }
  );

  // The admin is the org's owner in the policy's own check (its KV entry).
  kv.store.set(
    membershipCacheKey(ORG, ADMIN),
    JSON.stringify({ role: 'owner', status: 'active', joinedAt: JOINED_AT })
  );
});

// ─── GET /followers/me ───────────────────────────────────────────────────────

describe('GET /followers/me', () => {
  it('misses once, then answers from the cache', async () => {
    follows.add(`${ORG}:${PRIYA}`);
    expect(await dataOf(await following(ORG))).toEqual({ following: true });
    expect(await dataOf(await following(ORG))).toEqual({ following: true });
    expect(orgSpies.isFollowing).toHaveBeenCalledTimes(1);
    expect(orgSpies.isFollowing).toHaveBeenCalledWith(ORG, PRIYA);
  });

  it('a follow bumps it before it answers: the next read is the new value', async () => {
    expect(await dataOf(await following(ORG))).toEqual({ following: false });
    let bumpedWhenAnswered = false;
    const res = await send(
      `/api/organizations/${ORG}/followers`,
      { method: 'POST' },
      () => {
        bumpedWhenAnswered = kv.store.has(versionKey(PRIYA));
      }
    );
    expect(res.status).toBe(201);
    expect(bumpedWhenAnswered).toBe(true);
    expect(await dataOf(await following(ORG))).toEqual({ following: true });
    expect(orgSpies.isFollowing).toHaveBeenCalledTimes(2);
  });

  it('an unfollow bumps it before it answers', async () => {
    follows.add(`${ORG}:${PRIYA}`);
    expect(await dataOf(await following(ORG))).toEqual({ following: true });
    let bumpedWhenAnswered = false;
    await send(
      `/api/organizations/${ORG}/followers`,
      { method: 'DELETE' },
      () => {
        bumpedWhenAnswered = kv.store.has(versionKey(PRIYA));
      }
    );
    expect(bumpedWhenAnswered).toBe(true);
    expect(await dataOf(await following(ORG))).toEqual({ following: false });
  });

  it('never serves one person another’s answer (two people, one org)', async () => {
    follows.add(`${ORG}:${PRIYA}`);
    expect(await dataOf(await following(ORG, PRIYA))).toEqual({
      following: true,
    });
    expect(await dataOf(await following(ORG, JAMES))).toEqual({
      following: false,
    });
    expect(orgSpies.isFollowing).toHaveBeenLastCalledWith(ORG, JAMES);
  });

  it('never serves one org’s answer in another', async () => {
    follows.add(`${ORG}:${PRIYA}`);
    expect(await dataOf(await following(ORG))).toEqual({ following: true });
    expect(await dataOf(await following(OTHER_ORG))).toEqual({
      following: false,
    });
    expect(orgSpies.isFollowing).toHaveBeenLastCalledWith(OTHER_ORG, PRIYA);
  });

  it('a person’s bump leaves another person’s cached answer alone', async () => {
    follows.add(`${ORG}:${JAMES}`);
    await following(ORG, JAMES);
    await send(`/api/organizations/${ORG}/followers`, { method: 'POST' });
    await following(ORG, JAMES);
    expect(
      orgSpies.isFollowing.mock.calls.filter(([, u]) => u === JAMES)
    ).toHaveLength(1);
  });

  it('a failed cache read falls back to the database, with no error', async () => {
    follows.add(`${ORG}:${PRIYA}`);
    kv.failReadsOnce();
    const res = await following(ORG);
    expect(res.status).toBe(200);
    expect(await dataOf(res)).toEqual({ following: true });
    expect(orgSpies.isFollowing).toHaveBeenCalledTimes(1);
  });

  it('a failed database read caches nothing', async () => {
    orgSpies.isFollowing.mockRejectedValueOnce(new Error('neon down'));
    expect((await following(ORG)).status).toBe(500);
    follows.add(`${ORG}:${PRIYA}`);
    expect(await dataOf(await following(ORG))).toEqual({ following: true });
  });
});

// ─── GET /members/my-membership ──────────────────────────────────────────────

describe('GET /members/my-membership', () => {
  it('reads the row once, the offer every time', async () => {
    roles.set(`${ORG}:${PRIYA}`, 'subscriber');
    const first = await dataOf<{ role: string }>(await membership(ORG));
    const second = await dataOf<{ role: string }>(await membership(ORG));
    expect(first).toEqual(second);
    expect(first.role).toBe('subscriber');
    expect(orgSpies.findActiveMembership).toHaveBeenCalledTimes(1);
    expect(orgSpies.getMyMembership).toHaveBeenCalledTimes(2);
    expect(orgSpies.getMyMembership).toHaveBeenLastCalledWith(ORG, PRIYA, {
      membership: { role: 'subscriber', joinedAt: JOINED_AT },
    });
  });

  it('caches no membership too: most people are no member', async () => {
    await membership(ORG);
    const again = await dataOf<{ role: null }>(await membership(ORG));
    expect(again.role).toBeNull();
    expect(orgSpies.findActiveMembership).toHaveBeenCalledTimes(1);
  });

  it('fresh=true reads the database every time, never the cache', async () => {
    await membership(ORG);
    roles.set(`${ORG}:${PRIYA}`, 'owner');
    const fresh = await dataOf<{ role: string }>(
      await membership(ORG, PRIYA, true)
    );
    expect(fresh.role).toBe('owner');
    expect(orgSpies.findActiveMembership).toHaveBeenCalledTimes(2);
  });

  it('a role change bumps the member’s own version: their next read is the new role', async () => {
    roles.set(`${ORG}:${PRIYA}`, 'member');
    await membership(ORG);
    const res = await send(`/api/organizations/${ORG}/members/${PRIYA}`, {
      method: 'PATCH',
      as: ADMIN,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'admin' }),
    });
    expect(res.status).toBe(200);
    const after = await dataOf<{ role: string }>(await membership(ORG));
    expect(after.role).toBe('admin');
  });

  it('a removal bumps the member’s own version: they are no member next read', async () => {
    roles.set(`${ORG}:${PRIYA}`, 'member');
    await membership(ORG);
    const res = await send(`/api/organizations/${ORG}/members/${PRIYA}`, {
      method: 'DELETE',
      as: ADMIN,
    });
    expect(res.status).toBe(204);
    const after = await dataOf<{ role: null }>(await membership(ORG));
    expect(after.role).toBeNull();
  });

  it('never serves one person another’s row, nor one org’s in another', async () => {
    roles.set(`${ORG}:${PRIYA}`, 'admin');
    await membership(ORG, PRIYA);
    const james = await dataOf<{ role: null }>(await membership(ORG, JAMES));
    const elsewhere = await dataOf<{ role: null }>(
      await membership(OTHER_ORG, PRIYA)
    );
    expect(james.role).toBeNull();
    expect(elsewhere.role).toBeNull();
  });

  it('a failed cache read falls back to the database, with no error', async () => {
    roles.set(`${ORG}:${PRIYA}`, 'member');
    kv.failReadsOnce();
    const res = await membership(ORG);
    expect(res.status).toBe(200);
    expect((await dataOf<{ role: string }>(res)).role).toBe('member');
  });

  it('an org’s creation writes its owner’s row through: the first read is owner, from the cache', async () => {
    const res = await send('/api/organizations', {
      method: 'POST',
      as: ADMIN,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'New Org', slug: 'new-org-standing' }),
    });
    expect(res.status).toBe(201);
    // The database's first moments miss the row (Codex-jko8i): the cache
    // must not need it.
    roles.delete(`${NEW_ORG}:${ADMIN}`);
    const first = await dataOf<{ role: string; joinedAt: string }>(
      await membership(NEW_ORG, ADMIN)
    );
    expect(first).toMatchObject({ role: 'owner', joinedAt: CREATED_AT });
    expect(orgSpies.findActiveMembership).not.toHaveBeenCalled();
  });
});

// ─── Access is never decided by the cache ────────────────────────────────────

describe('the access check reads its own membership, never the cached row', () => {
  it('a cached "owner" row grants no management', async () => {
    // James's cached standing says owner; the database (the policy's own
    // read) says he is no member.
    kv.store.set(
      buildVersionedCacheKey(
        'cache',
        CacheType.PERSON_MEMBERSHIP(ORG),
        CacheType.COLLECTION_USER_LIBRARY(JAMES),
        BASE_VERSION
      ),
      JSON.stringify({ membership: { role: 'owner', joinedAt: JOINED_AT } })
    );
    const cached = await dataOf<{ role: string }>(await membership(ORG, JAMES));
    expect(cached.role).toBe('owner');
    const res = await send(`/api/organizations/${ORG}/members/${PRIYA}`, {
      method: 'DELETE',
      as: JAMES,
    });
    expect(res.status).toBe(403);
    expect(orgSpies.removeMember).not.toHaveBeenCalled();
  });
});

// ─── fresh=true only makes a read fresher ────────────────────────────────────

describe('fresh=true can only make a read fresher', () => {
  it('reads the caller’s own row, never another person’s cached one', async () => {
    roles.set(`${ORG}:${PRIYA}`, 'admin');
    await membership(ORG, PRIYA);
    const james = await dataOf<{ role: null }>(
      await membership(ORG, JAMES, true)
    );
    expect(james.role).toBeNull();
    expect(orgSpies.findActiveMembership).toHaveBeenLastCalledWith(ORG, JAMES);
  });

  it('writes no slot, so it cannot put a value into anyone’s cache', async () => {
    roles.set(`${ORG}:${PRIYA}`, 'admin');
    const before = kv.puts.length;
    await membership(ORG, PRIYA, true);
    await membership(ORG, JAMES, true);
    expect(kv.puts.length).toBe(before);
    // So the next cached read is still a miss, read from the database.
    await membership(ORG, JAMES);
    expect(orgSpies.findActiveMembership).toHaveBeenCalledTimes(3);
  });

  it('is the database’s answer when the cache is behind it, and leaves the cache as it was', async () => {
    roles.set(`${ORG}:${PRIYA}`, 'member');
    await membership(ORG);
    // The row changes with no bump (a lost one): the cache is behind.
    roles.set(`${ORG}:${PRIYA}`, 'admin');
    const fresh = await dataOf<{ role: string }>(
      await membership(ORG, PRIYA, true)
    );
    const cached = await dataOf<{ role: string }>(await membership(ORG));
    expect(fresh.role).toBe('admin');
    expect(cached.role).toBe('member');
  });
});

// ─── A removed member's next full load ───────────────────────────────────────

describe('a member removed by an admin', () => {
  it('the studio’s fresh read refuses them at once; the cached read drops them once the bump lands', async () => {
    roles.set(`${ORG}:${PRIYA}`, 'admin');
    expect((await dataOf<{ role: string }>(await membership(ORG))).role).toBe(
      'admin'
    );

    // A write that takes longer than the route's own work, so the removal
    // answers before its bump has landed, as it can in production.
    kv.slowWrites(200);
    const removal = await sendHeld(
      `/api/organizations/${ORG}/members/${PRIYA}`,
      { method: 'DELETE', as: ADMIN }
    );
    expect(removal.res.status).toBe(204);
    // The removal has answered; the bump of Priya's version is still in
    // flight (fire-and-forget). The studio guard's read does not wait for it.
    expect(kv.store.has(versionKey(PRIYA))).toBe(false);
    const studio = await dataOf<{ role: null }>(
      await membership(ORG, PRIYA, true)
    );
    expect(studio.role).toBeNull();

    // Once it has landed, the cached read (the For you gate's) has dropped
    // them too.
    await removal.drain();
    expect(kv.store.has(versionKey(PRIYA))).toBe(true);
    const gate = await dataOf<{ role: null }>(await membership(ORG));
    expect(gate.role).toBeNull();
  });
});
