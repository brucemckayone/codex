/**
 * Going into a portal, on the route: the person comes from the session, a
 * refusal reaches them as one, and their own version moves only when
 * something was written (their other tabs then read their portals again).
 *
 * `procedure()` is shimmed as in `journeys-shell-bumps.test.ts`; the policy
 * the route declares is read from the same shim.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface ProcedureConfig {
  policy: { auth?: string };
  handler: (ctx: unknown) => Promise<unknown>;
}
interface ShimRequest {
  req: { param: () => Record<string, string> };
  get: (key: string) => unknown;
  json: (body: unknown, status?: number) => unknown;
}

const invalidateUserLibrary = vi.hoisted(() => vi.fn());
vi.mock('@codex/cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@codex/cache')>()),
  invalidateUserLibrary,
}));
const policyOf = vi.hoisted(() => ({ last: undefined as unknown }));
vi.mock('@codex/worker-utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/worker-utils')>();
  const shim = (config: ProcedureConfig) => async (c: ShimRequest) => {
    policyOf.last = config.policy;
    return c.json({
      data: await config.handler({
        user: { id: 'the-session-user' },
        input: { params: c.req.param() },
        services: c.get('__testServices'),
        env: { CACHE_KV: {} },
        executionCtx: { waitUntil: () => {} },
        obs: undefined,
      }),
    });
  };
  return { ...actual, procedure: shim, multipartProcedure: shim };
});

// Below the mocks on purpose: see `journeys-shell-bumps.test.ts`.
import { ForbiddenError, InternalServiceError } from '@codex/service-errors';
import { Hono } from 'hono';
import journeys from '../journeys';

const COURSE_ID = '2c000000-0000-4000-8000-000000000001';
const DONE = {
  courseId: COURSE_ID,
  title: 'Bone Deep',
  completedAt: '2026-05-05T10:00:00.000Z',
};
const entry = (first: boolean, finished: (typeof DONE)[] = []) => ({
  enrolledAt: '2026-05-01T10:00:00.000Z',
  first,
  finished,
});

const enterPortal = vi.fn();
async function goIn() {
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    c.set('__testServices', { courseJourney: { enterPortal } });
    await next();
  });
  app.route('/api/journeys', journeys);
  app.onError((error, c) =>
    c.json({}, (error as unknown as { statusCode: 403 | 500 }).statusCode)
  );
  return app.request(`/api/journeys/courses/${COURSE_ID}/entry`, {
    method: 'POST',
  });
}

describe('POST /courses/:courseId/entry', () => {
  beforeEach(() => {
    enterPortal.mockReset();
    invalidateUserLibrary.mockReset();
  });

  it('needs somebody signed in, and is about nobody else', async () => {
    enterPortal.mockResolvedValue(entry(true));
    const res = await goIn();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: entry(true) });
    expect(policyOf.last).toMatchObject({ auth: 'required' });
    expect(enterPortal.mock.calls).toEqual([['the-session-user', COURSE_ID]]);
  });

  it.each([
    ['the first time', entry(true), 1],
    ['when it settles that they finished', entry(false, [DONE]), 1],
    ['not when they were there already', entry(false), 0],
  ])("moves the person's version: %s", async (_name, answer, times) => {
    enterPortal.mockResolvedValue(answer);
    await goIn();
    expect(invalidateUserLibrary).toHaveBeenCalledTimes(times);
    if (times) {
      expect(invalidateUserLibrary.mock.calls[0]?.[0]).toMatchObject({
        userId: 'the-session-user',
      });
    }
  });

  it('refuses with 403, and moves nothing', async () => {
    enterPortal.mockRejectedValue(new ForbiddenError('closed'));
    expect((await goIn()).status).toBe(403);
    expect(invalidateUserLibrary).not.toHaveBeenCalled();
  });

  it('moves it when the write failed and may still have landed', async () => {
    enterPortal.mockRejectedValue(new InternalServiceError('lost'));
    expect((await goIn()).status).toBe(500);
    expect(invalidateUserLibrary).toHaveBeenCalledTimes(1);
  });
});
