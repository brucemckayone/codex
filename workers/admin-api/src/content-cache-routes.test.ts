/**
 * The admin's content writes clear what content-api's clear (Codex-ficsq):
 * POST /api/admin/content/:contentId/publish, .../unpublish and
 * DELETE /api/admin/content/:contentId.
 *
 * Each route must call the shared `bumpOrgContentVersion` (worker-utils)
 * after the service returns, with the org id the route resolved, and with
 * the worker's env, execution context and observability client. The service
 * itself clears only the platform catalogue; the org's lists, slug caches,
 * topics and portals are cleared here. The helper's own four bumps are
 * pinned where it lives (worker-utils bump-org-content-version.test.ts).
 *
 * Harness: ownership-reassign-routes.test.ts's procedure() shim, with the
 * org id read from `?organizationId=` as the real org resolver does. The
 * helper is a spy, so no database or KV is touched.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

interface ProcedureConfig {
  input?: { params?: unknown };
  handler: (ctx: unknown) => Promise<unknown>;
  successStatus?: number;
}

type SafeParse = (v: unknown) => { success: boolean; data?: unknown };

const state = vi.hoisted(() => ({
  services: {} as Record<string, unknown>,
  order: [] as string[],
}));
const bumpOrgContentVersion = vi.hoisted(() => vi.fn());

vi.mock('@codex/security', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/security')>();
  return {
    ...actual,
    rateLimit: () => async (_c: unknown, next: () => Promise<void>) => next(),
  };
});

vi.mock('@codex/worker-utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/worker-utils')>();
  return {
    ...actual,
    bumpOrgContentVersion,
    procedure: (config: ProcedureConfig) => {
      return async (c: {
        req: {
          param: () => Record<string, string>;
          query: (name: string) => string | undefined;
        };
        env: unknown;
        executionCtx: unknown;
        json: (body: unknown, status?: number) => Response;
        body: (data: null, status?: number) => Response;
      }) => {
        const parsed = config.input?.params
          ? (config.input.params as { safeParse: SafeParse }).safeParse(
              c.req.param()
            )
          : { success: true, data: undefined };
        if (!parsed.success) {
          return c.json({ error: { code: 'VALIDATION_ERROR' } }, 400);
        }
        const ctx = {
          user: { id: 'owner_1', role: 'creator' },
          input: { params: parsed.data },
          services: state.services,
          organizationId: c.req.query('organizationId'),
          env: c.env,
          executionCtx: c.executionCtx,
          obs: undefined,
        };
        try {
          const result = await config.handler(ctx);
          if (config.successStatus === 204) return c.body(null, 204);
          return c.json({ data: result }, config.successStatus ?? 200);
        } catch (error) {
          const { statusCode = 500, code = 'INTERNAL_ERROR' } = error as {
            statusCode?: number;
            code?: string;
          };
          return c.json({ error: { code } }, statusCode as 500);
        }
      };
    },
  };
});

import app from './index';

const ORG_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const CONTENT_ID = '3c111111-1111-4111-8111-111111111abc';
const ENV = { ENVIRONMENT: 'test', CACHE_KV: {} };

const executionCtx = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined,
  props: {},
} as unknown as ExecutionContext;

function call(method: string, path: string) {
  return app.request(
    `http://localhost/api/admin/content/${CONTENT_ID}${path}?organizationId=${ORG_ID}`,
    { method },
    ENV,
    executionCtx
  );
}

let publishContent: ReturnType<typeof vi.fn>;
let unpublishContent: ReturnType<typeof vi.fn>;
let deleteContent: ReturnType<typeof vi.fn>;

beforeEach(() => {
  state.order = [];
  bumpOrgContentVersion.mockReset();
  bumpOrgContentVersion.mockImplementation(() => state.order.push('bump'));
  const service = (name: string, result: unknown) =>
    vi.fn(async () => {
      state.order.push(name);
      return result;
    });
  publishContent = service('service', { id: CONTENT_ID });
  unpublishContent = service('service', { id: CONTENT_ID });
  deleteContent = service('service', undefined);
  state.services = {
    adminContent: { publishContent, unpublishContent, deleteContent },
  };
});

describe.each([
  ['publish', 'POST', '/publish', () => publishContent, 200],
  ['unpublish', 'POST', '/unpublish', () => unpublishContent, 200],
  ['delete', 'DELETE', '', () => deleteContent, 204],
] as const)('admin content %s', (_name, method, path, service, status) => {
  it("bumps the content's org once, after the service returns", async () => {
    const response = await call(method, path);

    expect(response.status).toBe(status);
    expect(service()).toHaveBeenCalledWith(ORG_ID, CONTENT_ID);
    expect(bumpOrgContentVersion).toHaveBeenCalledTimes(1);
    const [env, ctx, orgId] = bumpOrgContentVersion.mock.calls[0] ?? [];
    expect(env).toMatchObject({ CACHE_KV: ENV.CACHE_KV });
    expect(ctx).toBe(executionCtx);
    expect(orgId).toBe(ORG_ID);
    expect(state.order).toEqual(['service', 'bump']);
  });

  it('does not bump when the service refuses', async () => {
    service().mockRejectedValueOnce(
      Object.assign(new Error('nope'), { statusCode: 404, code: 'NOT_FOUND' })
    );

    const response = await call(method, path);

    expect(response.status).toBe(404);
    expect(bumpOrgContentVersion).not.toHaveBeenCalled();
  });
});
