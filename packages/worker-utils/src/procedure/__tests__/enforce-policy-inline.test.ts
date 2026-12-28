/**
 * Characterization tests for `enforcePolicyInline`.
 *
 * These tests lock down the observable behavior of the policy-enforcement
 * function before it is refactored into per-phase helpers. Every branch must
 * stay green both before and after the refactor.
 *
 * Covered branches:
 *  - IP whitelist (3 paths)
 *  - auth: 'none' | 'optional' | 'required' | 'worker' | 'platform_owner'
 *  - role-based access control
 *  - org membership resolution (URL param UUID → subdomain → query param)
 *  - org management check (owner/admin only)
 *  - platform-owner bypass of membership check
 */
import {
  ForbiddenError,
  UnauthorizedError,
  ValidationError,
} from '@codex/service-errors';
import type { HonoEnv } from '@codex/shared-types';
import type { Context } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// --- Mocks ------------------------------------------------------------------
// `createSessionMiddleware` is a static import in helpers.ts — we can mock it
// at module scope. Each test supplies the behavior it needs.
vi.mock('../../auth-middleware', () => ({
  createSessionMiddleware: vi.fn(),
}));

// `./org-helpers` and `@codex/security` and `@codex/database` are dynamic
// imports inside `enforcePolicyInline`. vi.mock intercepts those too.
// `importOriginal` rather than a closed factory: `membershipCacheKey` must be
// the REAL builder, because a hand-written `membership:${orgId}:${userId}` here
// keeps passing if the production key format changes — the drift that let
// `invalidateMembershipCache` bump a key nobody read for three months
// (Codex-rxjwp). It also survives the module gaining an export, unlike the
// closed form (see the @codex/security note below for what that costs).
vi.mock('../org-helpers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../org-helpers')>()),
  extractOrganizationFromSubdomain: vi.fn(),
  checkOrganizationMembership: vi.fn(),
}));

// `enforcePolicyInline` now also pulls the rate limiter out of @codex/security,
// and a vi.mock factory is closed — every export the SUT destructures has to be
// present here or the whole file dies on a TypeError. The subject resolvers
// return null so `enforceRateLimit` short-circuits before it reaches a store:
// enforcement itself is proven in procedure-rate-limit.test.ts against the REAL
// limiter. `RATE_LIMIT_PRESETS` is stubbed anyway so this file cannot depend on
// that ordering.
vi.mock('@codex/security', () => ({
  workerAuth: vi.fn(),
  RATE_LIMIT_PRESETS: {
    api: {
      store: 'binding',
      maxRequests: 100,
      periodSeconds: 60,
      bindingName: 'RATE_LIMIT_API',
      keyPrefix: 'rl:api:',
    },
  },
  rateLimit: () => async (_c: unknown, next: () => Promise<void>) => {
    await next();
    return undefined;
  },
  combineSubjects: () => () => null,
  sessionSubject: () => () => null,
  trustedIpSubject: () => () => null,
}));

vi.mock('@codex/database', () => ({
  createDbClient: vi.fn(),
  schema: {
    organizationMemberships: {
      userId: 'userId-col-sentinel',
    },
  },
}));

// Import after mocks so that helpers.ts resolves to mocked modules.
import { createSessionMiddleware } from '../../auth-middleware';
import { enforcePolicyInline } from '../helpers';

// Import the mocked modules lazily in each test via `vi.mocked(await import(...))`
// rather than top-level so vitest's hoisting doesn't collide.

// --- Mock Context builder ---------------------------------------------------

interface MockCtxOptions {
  headers?: Record<string, string>;
  params?: Record<string, string>;
  query?: Record<string, string>;
  env?: Record<string, unknown>;
  vars?: Record<string, unknown>;
}

function makeCtx(opts: MockCtxOptions = {}): {
  ctx: Context<HonoEnv>;
  vars: Record<string, unknown>;
} {
  const vars: Record<string, unknown> = { ...opts.vars };
  const headers = opts.headers ?? {};
  const params = opts.params ?? {};
  const query = opts.query ?? {};

  const ctx = {
    req: {
      header(name?: string): string | undefined | Record<string, string> {
        if (name === undefined) return headers;
        // Hono is case-insensitive on header names
        const lower = name.toLowerCase();
        for (const k of Object.keys(headers)) {
          if (k.toLowerCase() === lower) return headers[k];
        }
        return undefined;
      },
      param(name?: string): string | Record<string, string> | undefined {
        return name === undefined ? params : params[name];
      },
      query(name?: string): string | Record<string, string> | undefined {
        return name === undefined ? query : query[name];
      },
    },
    env: opts.env ?? {},
    get(key: string): unknown {
      return vars[key];
    },
    set(key: string, value: unknown): void {
      vars[key] = value;
    },
  } as unknown as Context<HonoEnv>;

  return { ctx, vars };
}

// Helper to build a session middleware that either authenticates a user or
// returns a 401 Response (mimicking the real createSessionMiddleware shape).
function makeSessionMiddleware(opts: {
  user?: Record<string, unknown>;
  session?: Record<string, unknown>;
  authFails?: boolean;
}) {
  return async (c: Context<HonoEnv>, next: () => Promise<void>) => {
    if (opts.authFails) {
      return new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED' } }), {
        status: 401,
      });
    }
    if (opts.user) c.set('user', opts.user as never);
    if (opts.session) c.set('session', opts.session as never);
    await next();
    return undefined;
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

// ============================================================================
// IP Whitelist
// ============================================================================
describe('enforcePolicyInline · IP whitelist', () => {
  it('passes when allowedIPs is empty (default)', async () => {
    const { ctx } = makeCtx({ headers: { 'CF-Connecting-IP': '1.2.3.4' } });
    await expect(
      enforcePolicyInline(ctx, { auth: 'none', allowedIPs: [] })
    ).resolves.toBeUndefined();
  });

  it('passes when client IP is in whitelist', async () => {
    const { ctx } = makeCtx({ headers: { 'CF-Connecting-IP': '1.2.3.4' } });
    await expect(
      enforcePolicyInline(ctx, { auth: 'none', allowedIPs: ['1.2.3.4'] })
    ).resolves.toBeUndefined();
  });

  it('throws ForbiddenError when client IP is not in whitelist', async () => {
    const { ctx } = makeCtx({ headers: { 'CF-Connecting-IP': '9.9.9.9' } });
    await expect(
      enforcePolicyInline(ctx, { auth: 'none', allowedIPs: ['1.2.3.4'] })
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

// ============================================================================
// Auth: 'none'
// ============================================================================
describe("enforcePolicyInline · auth: 'none'", () => {
  it('returns without any checks', async () => {
    const { ctx } = makeCtx();
    await expect(
      enforcePolicyInline(ctx, { auth: 'none' })
    ).resolves.toBeUndefined();
    expect(createSessionMiddleware).not.toHaveBeenCalled();
  });
});

// ============================================================================
// Auth: 'worker'
// ============================================================================
describe("enforcePolicyInline · auth: 'worker'", () => {
  it('returns immediately when workerAuth flag already set in context', async () => {
    const { ctx } = makeCtx({ vars: { workerAuth: true } });
    await expect(
      enforcePolicyInline(ctx, { auth: 'worker' })
    ).resolves.toBeUndefined();
  });

  it('throws UnauthorizedError when WORKER_SHARED_SECRET is missing', async () => {
    const { ctx } = makeCtx({ env: {} });
    await expect(
      enforcePolicyInline(ctx, { auth: 'worker' })
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('passes when workerAuth middleware authenticates successfully', async () => {
    const sec = await import('@codex/security');
    vi.mocked(sec.workerAuth).mockReturnValue(
      async (_c: Context, next: () => Promise<void>) => {
        await next();
        return undefined;
      }
    );
    const { ctx } = makeCtx({ env: { WORKER_SHARED_SECRET: 'secret' } });
    await expect(
      enforcePolicyInline(ctx, { auth: 'worker' })
    ).resolves.toBeUndefined();
  });

  it('throws UnauthorizedError when workerAuth middleware returns a 401 Response', async () => {
    const sec = await import('@codex/security');
    vi.mocked(sec.workerAuth).mockReturnValue((async () => {
      return new Response(JSON.stringify({ error: 'bad signature' }), {
        status: 401,
      });
      // Hono types this slot as a union of TypedResponses; enforcePolicyInline
      // only reads `.status`, so a plain 401 Response is the honest fake.
    }) as unknown as ReturnType<typeof sec.workerAuth>);
    const { ctx } = makeCtx({ env: { WORKER_SHARED_SECRET: 'secret' } });
    await expect(
      enforcePolicyInline(ctx, { auth: 'worker' })
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('throws UnauthorizedError when workerAuth middleware rejects', async () => {
    const sec = await import('@codex/security');
    vi.mocked(sec.workerAuth).mockReturnValue(async () => {
      throw new Error('internal boom');
    });
    const { ctx } = makeCtx({ env: { WORKER_SHARED_SECRET: 'secret' } });
    await expect(
      enforcePolicyInline(ctx, { auth: 'worker' })
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });
});

// ============================================================================
// Auth: 'required'
// ============================================================================
describe("enforcePolicyInline · auth: 'required'", () => {
  it('throws UnauthorizedError when session middleware returns 401', async () => {
    vi.mocked(createSessionMiddleware).mockReturnValue(
      makeSessionMiddleware({ authFails: true })
    );
    const { ctx } = makeCtx();
    await expect(
      enforcePolicyInline(ctx, { auth: 'required' })
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('throws UnauthorizedError when no user is set after middleware', async () => {
    vi.mocked(createSessionMiddleware).mockReturnValue(
      makeSessionMiddleware({}) // no user, no fail
    );
    const { ctx } = makeCtx();
    await expect(
      enforcePolicyInline(ctx, { auth: 'required' })
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('passes when session middleware sets a user', async () => {
    vi.mocked(createSessionMiddleware).mockReturnValue(
      makeSessionMiddleware({ user: { id: 'u1', role: 'user' } })
    );
    const { ctx, vars } = makeCtx();
    await expect(
      enforcePolicyInline(ctx, { auth: 'required' })
    ).resolves.toBeUndefined();
    expect(vars.user).toMatchObject({ id: 'u1' });
  });

  it('skips session middleware when user is already in context', async () => {
    const { ctx } = makeCtx({ vars: { user: { id: 'u1', role: 'user' } } });
    await expect(
      enforcePolicyInline(ctx, { auth: 'required' })
    ).resolves.toBeUndefined();
    expect(createSessionMiddleware).not.toHaveBeenCalled();
  });
});

// ============================================================================
// Auth: 'optional'
// ============================================================================
describe("enforcePolicyInline · auth: 'optional'", () => {
  it('passes with no user (session middleware optional-mode)', async () => {
    vi.mocked(createSessionMiddleware).mockReturnValue(
      makeSessionMiddleware({})
    );
    const { ctx } = makeCtx();
    await expect(
      enforcePolicyInline(ctx, { auth: 'optional' })
    ).resolves.toBeUndefined();
  });

  it('passes with user set', async () => {
    vi.mocked(createSessionMiddleware).mockReturnValue(
      makeSessionMiddleware({ user: { id: 'u1', role: 'user' } })
    );
    const { ctx } = makeCtx();
    await expect(
      enforcePolicyInline(ctx, { auth: 'optional' })
    ).resolves.toBeUndefined();
  });
});

// ============================================================================
// Auth: 'platform_owner'
// ============================================================================
describe("enforcePolicyInline · auth: 'platform_owner'", () => {
  it('throws ForbiddenError when user role is not platform_owner', async () => {
    const { ctx } = makeCtx({ vars: { user: { id: 'u1', role: 'user' } } });
    await expect(
      enforcePolicyInline(ctx, { auth: 'platform_owner' })
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('passes and auto-resolves organizationId from membership for platform_owner', async () => {
    const { createDbClient } = await import('@codex/database');
    vi.mocked(createDbClient).mockReturnValue({
      query: {
        organizationMemberships: {
          findFirst: vi.fn().mockResolvedValue({ organizationId: 'org-42' }),
        },
      },
    } as never);

    const { ctx, vars } = makeCtx({
      vars: { user: { id: 'owner-1', role: 'platform_owner' } },
    });
    await expect(
      enforcePolicyInline(ctx, { auth: 'platform_owner' })
    ).resolves.toBeUndefined();
    expect(vars.organizationId).toBe('org-42');
    expect(vars.organizationRole).toBe('platform_owner');
  });

  it('does not overwrite organizationId if already set', async () => {
    const { ctx, vars } = makeCtx({
      vars: {
        user: { id: 'owner-1', role: 'platform_owner' },
        organizationId: 'preset-org',
      },
    });
    await expect(
      enforcePolicyInline(ctx, { auth: 'platform_owner' })
    ).resolves.toBeUndefined();
    expect(vars.organizationId).toBe('preset-org');
  });
});

// ============================================================================
// Role-based access control
// ============================================================================
describe('enforcePolicyInline · roles', () => {
  it('throws ForbiddenError when user role is not in allowed list', async () => {
    const { ctx } = makeCtx({ vars: { user: { id: 'u1', role: 'user' } } });
    await expect(
      enforcePolicyInline(ctx, {
        auth: 'required',
        roles: ['creator', 'admin'],
      })
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('passes when user role matches allowed list', async () => {
    const { ctx } = makeCtx({ vars: { user: { id: 'u1', role: 'creator' } } });
    await expect(
      enforcePolicyInline(ctx, {
        auth: 'required',
        roles: ['creator', 'admin'],
      })
    ).resolves.toBeUndefined();
  });

  it('passes when roles is empty (no role requirement)', async () => {
    const { ctx } = makeCtx({ vars: { user: { id: 'u1', role: 'user' } } });
    await expect(
      enforcePolicyInline(ctx, { auth: 'required', roles: [] })
    ).resolves.toBeUndefined();
  });
});

// ============================================================================
// Organization membership
// ============================================================================
describe('enforcePolicyInline · requireOrgMembership', () => {
  const UUID_A = '11111111-1111-4111-8111-111111111111';
  const UUID_B = '22222222-2222-4222-8222-222222222222';

  it('resolves org from UUID path param and runs membership check', async () => {
    const { checkOrganizationMembership, extractOrganizationFromSubdomain } =
      await import('../org-helpers');
    vi.mocked(checkOrganizationMembership).mockResolvedValue({
      role: 'member',
      status: 'active',
      joinedAt: new Date(),
    });

    const { ctx, vars } = makeCtx({
      vars: { user: { id: 'u1', role: 'user' } },
      params: { id: UUID_A },
    });
    await expect(
      enforcePolicyInline(ctx, {
        auth: 'required',
        requireOrgMembership: true,
      })
    ).resolves.toBeUndefined();
    expect(vars.organizationId).toBe(UUID_A);
    expect(vars.organizationRole).toBe('member');
    expect(extractOrganizationFromSubdomain).not.toHaveBeenCalled();
  });

  it('prefers an explicit :orgId over a generic :id on the same route', async () => {
    // Regression guard. The resolver read `params.id || params.orgId || ...`,
    // so a route declaring BOTH — notifications-api's
    // `/organizations/:orgId/:id` — resolved the org from the TEMPLATE id.
    // The membership check then ran against a non-existent org and every
    // legitimate org admin got a 403 before the handler could run.
    const { checkOrganizationMembership } = await import('../org-helpers');
    vi.mocked(checkOrganizationMembership).mockResolvedValue({
      role: 'admin',
      status: 'active',
      joinedAt: new Date(),
    });

    const { ctx, vars } = makeCtx({
      vars: { user: { id: 'u1', role: 'user' } },
      // UUID_A is the real organization; UUID_B is the template being edited.
      params: { orgId: UUID_A, id: UUID_B },
    });
    await expect(
      enforcePolicyInline(ctx, {
        auth: 'required',
        requireOrgMembership: true,
      })
    ).resolves.toBeUndefined();

    expect(vars.organizationId).toBe(UUID_A);
    expect(vars.organizationId).not.toBe(UUID_B);
    // And the membership check was asked about the ORG, not the template.
    // Signature is (organizationId, userId, env, obs, cacheWrite); assert the
    // two identity args positionally — `obs` is undefined here, which
    // expect.anything() deliberately does not match.
    const [orgArg, userArg] = vi.mocked(checkOrganizationMembership).mock
      .calls[0] as [string, string, ...unknown[]];
    expect(orgArg).toBe(UUID_A);
    expect(userArg).toBe('u1');
  });

  it('falls back to subdomain extraction when no UUID param', async () => {
    const { checkOrganizationMembership, extractOrganizationFromSubdomain } =
      await import('../org-helpers');
    vi.mocked(extractOrganizationFromSubdomain).mockResolvedValue(UUID_B);
    vi.mocked(checkOrganizationMembership).mockResolvedValue({
      role: 'owner',
      status: 'active',
      joinedAt: new Date(),
    });

    const { ctx, vars } = makeCtx({
      vars: { user: { id: 'u1', role: 'user' } },
      headers: { host: 'acme.revelations.studio' },
    });
    await expect(
      enforcePolicyInline(ctx, {
        auth: 'required',
        requireOrgMembership: true,
      })
    ).resolves.toBeUndefined();
    expect(vars.organizationId).toBe(UUID_B);
  });

  it('falls back to organizationId query param when subdomain yields nothing', async () => {
    const { checkOrganizationMembership, extractOrganizationFromSubdomain } =
      await import('../org-helpers');
    vi.mocked(extractOrganizationFromSubdomain).mockResolvedValue(null);
    vi.mocked(checkOrganizationMembership).mockResolvedValue({
      role: 'member',
      status: 'active',
      joinedAt: new Date(),
    });

    const { ctx, vars } = makeCtx({
      vars: { user: { id: 'u1', role: 'user' } },
      query: { organizationId: UUID_A },
    });
    await expect(
      enforcePolicyInline(ctx, {
        auth: 'required',
        requireOrgMembership: true,
      })
    ).resolves.toBeUndefined();
    expect(vars.organizationId).toBe(UUID_A);
  });

  // ----- Invalid-UUID rejection on query-param path (Codex-d3g6 sub-item 1) -----
  // The query-param fallback must reject malformed UUIDs the same way the path-
  // param fallback does — otherwise an attacker could bypass scope by injecting
  // an arbitrary string. The current implementation falls through to the
  // ValidationError ('ORG_CONTEXT_REQUIRED') when no valid UUID is resolvable.

  it('rejects non-UUID query-param value with ValidationError when no other resolution path', async () => {
    const { extractOrganizationFromSubdomain } = await import('../org-helpers');
    vi.mocked(extractOrganizationFromSubdomain).mockResolvedValue(null);

    const { ctx } = makeCtx({
      vars: { user: { id: 'u1', role: 'user' } },
      query: { organizationId: 'not-a-uuid' },
    });
    await expect(
      enforcePolicyInline(ctx, {
        auth: 'required',
        requireOrgMembership: true,
      })
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects numeric-string query-param value (123) with ValidationError', async () => {
    const { extractOrganizationFromSubdomain } = await import('../org-helpers');
    vi.mocked(extractOrganizationFromSubdomain).mockResolvedValue(null);

    const { ctx } = makeCtx({
      vars: { user: { id: 'u1', role: 'user' } },
      query: { organizationId: '123' },
    });
    await expect(
      enforcePolicyInline(ctx, {
        auth: 'required',
        requireOrgMembership: true,
      })
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects empty-string query-param value with ValidationError', async () => {
    const { extractOrganizationFromSubdomain } = await import('../org-helpers');
    vi.mocked(extractOrganizationFromSubdomain).mockResolvedValue(null);

    const { ctx } = makeCtx({
      vars: { user: { id: 'u1', role: 'user' } },
      query: { organizationId: '' },
    });
    await expect(
      enforcePolicyInline(ctx, {
        auth: 'required',
        requireOrgMembership: true,
      })
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('throws ValidationError (ORG_CONTEXT_REQUIRED) when no org can be resolved', async () => {
    const { extractOrganizationFromSubdomain } = await import('../org-helpers');
    vi.mocked(extractOrganizationFromSubdomain).mockResolvedValue(null);

    const { ctx } = makeCtx({ vars: { user: { id: 'u1', role: 'user' } } });
    await expect(
      enforcePolicyInline(ctx, {
        auth: 'required',
        requireOrgMembership: true,
      })
    ).rejects.toBeInstanceOf(ValidationError);
  });

  // ----- Prevention test for the WP-3 `/agreements/propose` regression -----
  // Routes that put `organizationId` in the REQUEST BODY are broken by
  // construction: `resolveOrganizationId()` reads URL params, subdomain, or
  // the QUERY STRING — never body — and policy enforcement (Step 1) runs
  // BEFORE input validation (Step 3), so the body has not been parsed by
  // the time the resolver fires. This test pins that contract: even if a
  // future refactor adds body reading capability to the Hono request mock,
  // the resolver must not depend on it. If you change `resolveOrganizationId`
  // to read body, this test must be updated AND the doc-comment on
  // `proposeAgreementInputSchema` should be revised.
  it('does NOT read request body to resolve organizationId (body content is ignored)', async () => {
    const { extractOrganizationFromSubdomain } = await import('../org-helpers');
    vi.mocked(extractOrganizationFromSubdomain).mockResolvedValue(null);

    // makeCtx does NOT expose `req.json` — this is the structural proof
    // that `resolveOrganizationId` cannot read body. We additionally
    // assert the function rejects with ValidationError when no other
    // resolution path succeeds, confirming the resolver never falls
    // back to "look in the body".
    const { ctx } = makeCtx({
      vars: { user: { id: 'u1', role: 'user' } },
      // No params, no query, no subdomain — only a "body" exists in a
      // real request but the resolver must not see it.
    });
    await expect(
      enforcePolicyInline(ctx, {
        auth: 'required',
        requireOrgMembership: true,
      })
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('throws ForbiddenError when user is not a member', async () => {
    const { checkOrganizationMembership } = await import('../org-helpers');
    vi.mocked(checkOrganizationMembership).mockResolvedValue(null);

    const { ctx } = makeCtx({
      vars: { user: { id: 'u1', role: 'user' } },
      params: { id: UUID_A },
    });
    await expect(
      enforcePolicyInline(ctx, {
        auth: 'required',
        requireOrgMembership: true,
      })
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('skips membership check for platform_owner accessing via UUID param', async () => {
    const { checkOrganizationMembership } = await import('../org-helpers');

    const { ctx, vars } = makeCtx({
      vars: { user: { id: 'owner-1', role: 'platform_owner' } },
      params: { id: UUID_A },
    });
    await expect(
      enforcePolicyInline(ctx, {
        auth: 'required',
        requireOrgMembership: true,
      })
    ).resolves.toBeUndefined();
    expect(checkOrganizationMembership).not.toHaveBeenCalled();
    expect(vars.organizationId).toBe(UUID_A);
    expect(vars.organizationRole).toBe('platform_owner');
  });

  it('ignores non-UUID path param and falls back to subdomain', async () => {
    const { extractOrganizationFromSubdomain, checkOrganizationMembership } =
      await import('../org-helpers');
    vi.mocked(extractOrganizationFromSubdomain).mockResolvedValue(UUID_B);
    vi.mocked(checkOrganizationMembership).mockResolvedValue({
      role: 'member',
      status: 'active',
      joinedAt: new Date(),
    });

    const { ctx, vars } = makeCtx({
      vars: { user: { id: 'u1', role: 'user' } },
      params: { id: 'not-a-uuid' },
      headers: { host: 'acme.revelations.studio' },
    });
    await expect(
      enforcePolicyInline(ctx, {
        auth: 'required',
        requireOrgMembership: true,
      })
    ).resolves.toBeUndefined();
    expect(vars.organizationId).toBe(UUID_B);
  });
});

// ============================================================================
// The owner alone
// ============================================================================
describe('enforcePolicyInline · requireOrgOwner', () => {
  const UUID_A = '11111111-1111-4111-8111-111111111111';
  const asked = async (role: string | null, userRole = 'user') => {
    const { checkOrganizationMembership } = await import('../org-helpers');
    vi.mocked(checkOrganizationMembership).mockResolvedValue(
      role ? { role, status: 'active', joinedAt: new Date() } : null
    );
    const { ctx } = makeCtx({
      vars: { user: { id: 'u1', role: userRole } },
      params: { id: UUID_A },
    });
    return enforcePolicyInline(ctx, {
      auth: 'required',
      requireOrgOwner: true,
    });
  };

  it.each([
    'admin',
    'creator',
    'member',
    'subscriber',
    null,
  ])('refuses %s', async (role) => {
    await expect(asked(role)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('passes the owner', async () => {
    await expect(asked('owner')).resolves.toBeUndefined();
  });

  // As on every route that names the space in its address.
  it("passes the platform's own owner, who is in no space", async () => {
    await expect(asked(null, 'platform_owner')).resolves.toBeUndefined();
  });

  // An admin passes that one, so the two together must not let one through.
  it('stands beside requireOrgManagement', async () => {
    const { checkOrganizationMembership } = await import('../org-helpers');
    vi.mocked(checkOrganizationMembership).mockResolvedValue({
      role: 'admin',
      status: 'active',
      joinedAt: new Date(),
    });
    const { ctx } = makeCtx({
      vars: { user: { id: 'u1', role: 'user' } },
      params: { id: UUID_A },
    });
    await expect(
      enforcePolicyInline(ctx, {
        auth: 'required',
        requireOrgManagement: true,
        requireOrgOwner: true,
      })
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

// ============================================================================
// Organization management
// ============================================================================
describe('enforcePolicyInline · requireOrgManagement', () => {
  const UUID_A = '11111111-1111-4111-8111-111111111111';

  it("throws ForbiddenError when member role is 'member'", async () => {
    const { checkOrganizationMembership } = await import('../org-helpers');
    vi.mocked(checkOrganizationMembership).mockResolvedValue({
      role: 'member',
      status: 'active',
      joinedAt: new Date(),
    });

    const { ctx } = makeCtx({
      vars: { user: { id: 'u1', role: 'user' } },
      params: { id: UUID_A },
    });
    await expect(
      enforcePolicyInline(ctx, {
        auth: 'required',
        requireOrgManagement: true,
      })
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("passes when member role is 'owner'", async () => {
    const { checkOrganizationMembership } = await import('../org-helpers');
    vi.mocked(checkOrganizationMembership).mockResolvedValue({
      role: 'owner',
      status: 'active',
      joinedAt: new Date(),
    });

    const { ctx } = makeCtx({
      vars: { user: { id: 'u1', role: 'user' } },
      params: { id: UUID_A },
    });
    await expect(
      enforcePolicyInline(ctx, {
        auth: 'required',
        requireOrgManagement: true,
      })
    ).resolves.toBeUndefined();
  });

  it("passes when member role is 'admin'", async () => {
    const { checkOrganizationMembership } = await import('../org-helpers');
    vi.mocked(checkOrganizationMembership).mockResolvedValue({
      role: 'admin',
      status: 'active',
      joinedAt: new Date(),
    });

    const { ctx } = makeCtx({
      vars: { user: { id: 'u1', role: 'user' } },
      params: { id: UUID_A },
    });
    await expect(
      enforcePolicyInline(ctx, {
        auth: 'required',
        requireOrgManagement: true,
      })
    ).resolves.toBeUndefined();
  });
});
